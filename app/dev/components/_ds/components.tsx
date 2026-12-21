"use client";
// TSP Design System — component entries.
//
// The canonical entries, added by review. The first batch is captured from the
// LOGIN page (app/login/page.tsx + components/login/WarmLoginForm.tsx) — the
// cleanest page in the app, approved as the starting reference. Every preview
// reuses the REAL component where one exists (BrandMark, LabelInput, arc Button,
// the provider icons) or replicates the exact source markup where the element is
// inline JSX. Nothing here is a lookalike or an invention.
//
// Light-surface note: the auth page is light-only, so these specimens render on
// their native white card. A dark-theme canonical is a future decision — the
// workspace theme toggle still themes the surrounding chrome.

import { useState, useEffect, useRef } from "react";
import type { ReactNode, CSSProperties } from "react";
import type { ComponentEntry } from "./registry";
import { AREAS } from "./registry";
import { IconCatalog } from "./IconCatalog";
import { BrandMark } from "@/components/brand/BrandMark";
import { LabelInput } from "@/components/ui/LabelInput";
import { Button, buttonClasses } from "@/components/arc/button/button";
import type { ButtonVariant } from "@/components/arc/button/button-classes";
import { InfoTip } from "@/components/ui/InfoTip";
import { GoogleIcon } from "@/components/login/GoogleIcon";
import { MicrosoftIcon } from "@/components/login/MicrosoftIcon";
import { House, BellRinging, WarningCircle, WarningOctagon, Eye, ArrowRight, ArrowLeft, X, CaretDown, PaperPlaneTilt, Plus, Envelope, UsersThree, MagnifyingGlass, Clock, NotePencil } from "@phosphor-icons/react";
// Icons for the info-card (SetupCard) empty-state variants gallery.
import { ChartBar as ChartBarIC, LinkSimple as LinkSimpleIC, FolderOpen as FolderOpenIC, Handshake as HandshakeIC, Timer as TimerIC, TrendUp as TrendUpIC, Funnel as FunnelIC, ChatCircleDots as ChatCircleDotsIC, ListChecks as ListChecksIC, CheckSquare as CheckSquareIC, Key as KeyIC } from "@phosphor-icons/react";
import { WELCOME_STEPS_CSS } from "@/components/agent/welcome-steps-styles";
import { LiquidToggle } from "@/components/ui/LiquidToggle";
import { MessageEditor, type MessageAttachment, type SigStyle } from "@/components/compose/MessageEditor";
import { TrustStrip } from "@/components/ui/TrustStrip";
import { PageTitle } from "@/components/ui/PageTitle";
import { StarRating } from "@/components/ui/StarRating";
import type { SignatureStyleOption } from "@/lib/email/signature-options";
// Real hub dataviz + stat canonicals — rendered live below (not reproduced inline),
// so a gallery specimen can never drift from the shipped component.
import { StatNumber } from "@/components/ui/StatNumber";
import { StatBlock } from "@/components/ui/StatBlock";
import { MiniTable } from "@/components/ui/MiniTable";
import { Donut } from "@/components/ui/Donut";
import { HeatBand } from "@/components/ui/HeatBand";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { CountPill } from "@/components/ui/CountPill";
import { AnimatedClock } from "@/components/ui/AnimatedClock";
import { StatCards } from "@/components/ui/StatCards";
import { FilterCheckbox } from "@/components/ui/FilterCheckbox";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { CountBadge } from "@/components/ui/CountBadge";
import { StatusDot } from "@/components/ui/StatusDot";
import { StepDots } from "@/components/ui/StepDots";
import { StackedBar } from "@/components/ui/StackedBar";
import { LegendItem } from "@/components/ui/LegendItem";
import { DeltaIndicator } from "@/components/ui/DeltaIndicator";
import { PanelHeader } from "@/components/ui/PanelHeader";
import { FeedRowShell } from "@/components/ui/FeedRowShell";
import { GlassTabs } from "@/components/ui/GlassTabs";
import { FilterRail, FilterDropdowns, type FilterRailGroup } from "@/components/ui/FilterRail";
import { IconChip } from "@/components/ui/IconChip";
import { ActivityRow } from "@/components/ui/ActivityRow";
import { OnboardingHero } from "@/components/ui/OnboardingHero";
import { PropertyThumb } from "@/components/ui/PropertyThumb";
import { Pill } from "@/components/ui/Pill";
import { Tag as TagI, ChatCircle as ChatCircleII } from "@phosphor-icons/react";
import { StatusPill } from "@/components/reminders/StatusPill";
import { EmailActivityChart } from "@/components/automated-emails/EmailActivityChart";
import { CaretRight as CaretRightI } from "@phosphor-icons/react";
import { ChaseBar } from "@/components/enquiries/ChaseBar";
import { TodoTabs } from "@/components/agent/TodoTabs";
import { SectionHeader } from "@/components/agent/SectionHeader";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { ListChecks as ListChecksI } from "@phosphor-icons/react";
import { WarningCircle as WarningCircleI, CheckCircle as CheckCircleI, CalendarBlank as CalendarBlankI, ClockCountdown as ClockCountdownI, ChatCircleDots as ChatCircleDotsI, PaperPlaneTilt as PaperPlaneTiltI } from "@phosphor-icons/react";

// The arc primitives — now committed on this branch, so the gallery renders the
// real components (previously stubbed to null while the arc library was pending).
import { Checkbox } from "@/components/arc/checkbox/checkbox";
import { OtpInput } from "@/components/arc/otp-input/otp-input";
import { RadioGroup } from "@/components/arc/radio-group/radio-group";
import { CookieConsent } from "@/components/arc/cookie-consent/cookie-consent";
import { ChipGroup } from "@/components/arc/chip-group/chip-group";
import { CheckCardGroup } from "@/components/arc/check-card-group/check-card-group";
import "@/components/arc/cookie-consent/scope.css";

// ── Phase 0 catalogue-gap sweep (2026-11) ───────────────────────────────────
// Shared primitives already built + widely used across the app but not yet
// represented as formal catalog entries. Added at `not-reviewed` status with a
// `conformance` tag (canonical ≠ approved). Every preview mounts the REAL
// component. Competing pairs (SegmentedSwitch vs arc segmented-control; the two
// £ inputs) are tagged conformance `unknown` — the which-is-canonical call is a
// later (Phase 5) comparison decision, not pre-empted here.
import { Select } from "@/components/ui/Select";
import { DateField } from "@/components/ui/DateField";
import { SegmentedSwitch } from "@/components/ui/SegmentedSwitch";
import { NumberedTimeline } from "@/components/ui/NumberedTimeline";
import { PriceField } from "@/components/ui/PriceField";
import { PriceInput } from "@/components/ui/PriceInput";
import { Modal, ModalHeader, ModalBody, ModalFooter } from "@/components/ui/Modal";
import { Drawer, DrawerHeader, DrawerBody, DrawerFooter } from "@/components/ui/Drawer";
import { Popover, PopoverMenuItem, PopoverDivider, Tooltip } from "@/components/ui/Popover";
import { ContactAvatar, UserAvatar, ActorAvatar, AvatarStack } from "@/components/ui/Avatar";
import { PencilSimple, Trash, ArrowsClockwise, Lock } from "@phosphor-icons/react";

// ── Phase 1 — file-detail surface (shell + 11 tabs) ─────────────────────────
// Shared surfaces + banners mount the REAL component; DB/session-coupled
// composites are FAITHFUL REPRESENTATIONS (exact markup + values from source),
// flagged pending Ellis's visual verification. All entries `not-reviewed`.
import { AgentBanner } from "@/components/ui/AgentBanner";
import { GlassCard } from "@/components/glass/GlassCard";
import type { GlassVariantId } from "@/lib/glass/variants";
import { AutoChaseCountdown } from "@/components/reminders/AutoChaseCountdown";
import { WarningOctagon as WarnOctI } from "@phosphor-icons/react";

// ── Phase 1 blocker-resolution batch (FILE10) ───────────────────────────────
// The four implementations that could not be previewed in the first pass, now
// resolved per Ellis (2026-11-27): DictationMic + EmailPreviewFrame mount the
// REAL component with safe fixtures (no mic, no network — the email iframe has
// no allow-scripts); ChainGeoMap is a FIXTURE REPRESENTATION (a live mount hits
// Carto tiles + postcodes.io + /api/chain/routes, all forbidden here) built on
// the maplibre-free shared palette; LinkCard is catalogued as an UNREACHABLE
// LEGACY representation (gated out by USE_COMPACT_TIMELINE=true in ChainDrawer).
import { DictationMic } from "@/components/dictation/DictationMic";
import type { DictationControls } from "@/components/dictation/useDictation";
import { EmailPreviewFrame } from "@/components/email/EmailPreviewFrame";
import { CHAIN_STATUS_COLOR, CHAIN_STATUS_LABEL } from "@/components/chain/chain-map-shared";
import { ShareNetwork, MapPin } from "@phosphor-icons/react";

// ── Phase 2 — settings cluster (account + business) ─────────────────────────
// The account (/agent/account/*) + business (/agent/settings/*) settings
// surfaces. Business re-imports most account components via props/variants, so
// shared ones are catalogued ONCE with a variant note; Billing + Team are the
// two genuine forks, captured as distinct implementations. Mountable chrome /
// primitives mount the REAL component; session/DB/network-coupled forms are
// faithful representations. All entries `not-reviewed`.
import { AccountCard } from "@/components/account/chrome/AccountCard";
import { AccountPageHeader } from "@/components/account/chrome/AccountPageHeader";
import { SectionMasterControl } from "@/components/account/chrome/SectionMasterControl";
import { RowActionsMenu } from "@/components/account/chrome/RowActionsMenu";
import { AccountSidebarUser } from "@/components/account/chrome/AccountSidebarUser";
import { AccountDrawer } from "@/components/account/chrome/AccountDrawer";
import { AccountLeftNav } from "@/components/account/chrome/AccountLeftNav";
import { BusinessSettingsNav } from "@/components/account/chrome/BusinessSettingsNav";
import { TeamMemberRow } from "@/components/account/v2/TeamMemberRow";
import { SettingsNote } from "@/components/ui/SettingsNote";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { SheetBandHeader } from "@/components/ui/SheetHeader";
import { User as UserI, CreditCard as CreditCardI, Buildings as BuildingsI, ShieldCheck as ShieldCheckI } from "@phosphor-icons/react";
// SET2 — profile & appearance (real components, mounted with fixture data;
// useAgentToast has a no-op default + useRouter is /dev-safe, so server actions
// only no-op/guard on user action).
import { ProfileFormPlain } from "@/components/account/v2/ProfileFormPlain";
import { EmailSignatureCard, type SignatureInitial } from "@/components/account/v2/EmailSignatureCard";
import { WritingStyleCard } from "@/components/account/v2/WritingStyleCard";
import { AccountDangerZonePlain } from "@/components/account/v2/AccountDangerZonePlain";
import { AppColourStudio } from "@/components/account/v2/AppColourStudio";
import { BrandColorPicker } from "@/components/account/v2/BrandColorPicker";
import { ThemePickerPlain } from "@/components/account/v2/ThemePickerPlain";
// SET3 — security + notifications (real components; TwoFactor reads status on
// mount, settles to its real state; notification prefs seeded from the default).
import { ChangePasswordCard } from "@/components/account/v2/ChangePasswordCard";
import { TwoFactorCard } from "@/components/account/v2/TwoFactorCard";
import { SessionsCard } from "@/components/account/v2/SessionsCard";
import { EmailNotificationsSectionPlain } from "@/components/account/v2/EmailNotificationsSectionPlain";
import { MobilePushSection } from "@/components/agent/settings/MobilePushSection";
import { SilencedFilesSectionPlain } from "@/components/account/v2/SilencedFilesSectionPlain";
import { DEFAULT_NOTIFICATION_PREFS } from "@/lib/agent/notification-prefs";
// SET4 — billing fork (agency v2 data-displays mount with fixtures; Stripe +
// async-server pieces are faithful representations).
import { MetricsStrip } from "@/components/billing/v2/MetricsStrip";
import { BuildingInvoiceHero } from "@/components/billing/v2/BuildingInvoiceHero";
import { InvoiceHistoryLines } from "@/components/billing/v2/InvoiceHistoryLines";
import { PlanTermsCollapsed } from "@/components/billing/v2/PlanTermsCollapsed";
import { CancelPlanButton } from "@/components/progression/CancelPlanButton";
// SET5 — team fork (agency roster + business team mount with fixtures; fetch-on-
// mount orchestrator + manage drawer are representations).
import { AgencyNameForm } from "@/components/account/v2/AgencyNameForm";
import { JoinRequestsPlain } from "@/components/account/v2/JoinRequestsPlain";
import { TeamListViewPlain } from "@/components/account/v2/TeamListViewPlain";
import { InviteDirectorPlain } from "@/components/account/v2/InviteDirectorPlain";
import { BusinessTeamView } from "@/components/progression/BusinessTeamView";
import type { BusinessTeamMember } from "@/lib/services/progression-clients";
// SET6 — business identity + chasing (mountable forms seeded from defaults).
import { BusinessIdentityForm } from "@/components/progression/BusinessIdentityForm";
import { BusinessVatForm } from "@/components/progression/BusinessVatForm";
import { BusinessBillingPointForm } from "@/components/progression/BusinessBillingPointForm";
import { BusinessAutomationForm } from "@/components/progression/BusinessAutomationForm";
import { AgencyChaseGrid } from "@/components/automation/AgencyChaseGrid";
import { AutomationSettingsForm } from "@/components/automation/AutomationSettingsForm";
import { DEFAULT_CHASE_PREFS } from "@/lib/services/progressor-chase-prefs";
// SET7 — client portal + welcome call (mountable toggles/links/editor).
import { AutoInviteToggle } from "@/components/account/client-portal/AutoInviteToggle";
import { BusinessInviteMode } from "@/components/account/client-portal/BusinessInviteMode";
import { AiExplainerToggle } from "@/components/account/client-portal/AiExplainerToggle";
import { AiExplainerTryIt } from "@/components/account/client-portal/AiExplainerTryIt";
import { PreviewPortalLink } from "@/components/account/client-portal/PreviewPortalLink";
import { AgentDemoLink } from "@/components/account/client-portal/AgentDemoLink";
import { AgencyWelcomeCallEditor } from "@/components/welcome-call/AgencyWelcomeCallEditor";
import { DEFAULT_WELCOME_CALL_SCRIPT } from "@/lib/intro-call/script";
// SET8 — emails + templates + connections (mountable: tabs, rich editor,
// connections matrix via its demo prop, provider logos, weekly-brief modal;
// the Studio/editor/Stripe-ish surfaces are representations).
import { EmailsTabs } from "@/components/account/emails/EmailsTabs";
import { TemplateRichEditor } from "@/components/account/templates/TemplateRichEditor";
import { ConnectionsMatrix, type ConnectionsMatrixDemo } from "@/components/account/ConnectionsMatrix";
import { GmailLogo, OutlookLogo, ICloudLogo, ZohoLogo, YahooLogo, GenericMailLogo, ProviderLogo } from "@/components/account/provider-logos";
import { WeeklyBriefPreviewModal } from "@/components/account/WeeklyBriefPreviewModal";
// ── Phase 3 — remaining agent / sales-prog pages ────────────────────────────
// These surfaces are overwhelmingly page-level, session/DB/visibility-scoped
// server composites (All Files, new-sale, hub, chains, completions, analytics,
// partners, clients, …). Per the established AppShell/FileShell precedent, such
// surfaces are faithful REPRESENTATIONS (flagged), reproducing structure + states
// from the real code; the genuinely pure leaf primitives mount the REAL
// component. The SafePreviewGuard makes even the mounted-real ones click-safe.
// All entries `not-reviewed`.
import { AllFilesEmptyState } from "@/components/transactions/AllFilesEmptyState";
import { ActiveFilterBanner } from "@/components/transactions/ActiveFilterBanner";
import { AgencyMeshMark } from "@/components/progression/AgencyMeshMark";
// ── Phase 4 — auth / onboarding residuals ───────────────────────────────────
// Token/session-light flows; the page compositions are representations, the
// pure claim controls + SetupTwoFaForm (via its `preview` prop) mount real.
// ── Interaction-audit approved patterns (2026-11-27) ────────────────────────
// The approved interaction improvements, catalogued here like everything else:
// not-reviewed, with byte-for-byte source refs to both the CURRENT behaviour
// and the APPROVED implementation (the audit's motion-kit). Previews mount the
// real approved primitives so they can never drift. Full record:
// docs/audits/INTERACTION_UX_AUDIT.md + /dev/interaction-audit.
import { SuccessButton as IaSuccessButton, Pressable as IaPressable, MorphIcon as IaMorphIcon, Collapse as IaCollapse, MOTION as IA_MOTION, useReducedMotionPref as useIaReducedMotion } from "../../interaction-audit/_audit/motion-kit";
import { Copy as CopyI2, Check as CheckI2, Eye as EyeI2, EyeSlash as EyeSlashI2, DotsThreeVertical as DotsI2 } from "@phosphor-icons/react";
import { SetupTwoFaForm } from "@/components/auth/SetupTwoFaForm";
import { ClaimLogo } from "@/components/claim/ClaimLogo";
import { ClaimHouseGlyph } from "@/components/claim/ClaimHouseGlyph";
import { ClaimCountUp } from "@/components/claim/ClaimCountUp";
import { ClaimPasswordToggle } from "@/components/claim/ClaimPasswordToggle";
import { ClaimCtaButton } from "@/components/claim/ClaimCtaButton";

const CORAL = "#FF6B4A";

/** The native light auth surface these specimens live on, so they read exactly
 *  as they do in production regardless of the workspace theme. */
function Stage({ children, pad = 22, width = 360, wide = false }: { children: ReactNode; pad?: number; width?: number; wide?: boolean }) {
  return (
    <div style={{ background: "#ffffff", borderRadius: 14, border: "1px solid rgba(23,23,30,0.06)", padding: pad, width: "100%", maxWidth: wide ? "100%" : width, boxShadow: "0 1px 3px rgba(30,20,15,0.06)" }}>
      {children}
    </div>
  );
}

/** Tiny uppercase caption used to label dataviz specimens in the gallery. */
const LBL: CSSProperties = { fontSize: 10, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--agent-text-muted)", display: "block", marginBottom: 4, fontWeight: 600 };

/* Interactive demos for the stateful register elements — faithful to the real
   markup in app/register/RegisterForm.tsx. */
function TermsCheckboxDemo() {
  const [on, setOn] = useState(true);
  return (
    <div className="arc-scope" style={{ "--control-on": CORAL, "--control-glyph": "#ffffff" } as CSSProperties}>
      <Checkbox
        checked={on}
        onCheckedChange={(v: boolean) => setOn(v === true)}
        label={<span style={{ fontSize: 12, color: "rgba(32,36,46,0.60)", fontWeight: 400, lineHeight: 1.5 }}>I agree to the <span style={{ color: CORAL, fontWeight: 500 }}>Terms of Service</span> and <span style={{ color: CORAL, fontWeight: 500 }}>Privacy Policy</span></span>}
      />
    </div>
  );
}

function LiquidToggleDemo() {
  const [on, setOn] = useState(true);
  return <LiquidToggle checked={on} onChange={setOn} width={44} height={24} />;
}

function RoleRadioDemo() {
  const [role, setRole] = useState("director");
  return (
    <div style={{ width: "100%" }}>
      <RadioGroup
        label="What's your role?"
        name="ds-role"
        value={role}
        onValueChange={setRole}
        options={[
          { value: "director", label: "Director", description: "Manage your agency, view all sales and oversee your team." },
          { value: "negotiator", label: "Negotiator", description: "View your sales and request support from your sales progressor." },
        ]}
      />
    </div>
  );
}

function ChipGroupDemo() {
  const [v, setV] = useState<string[]>(["either"]);
  return (
    <div className="arc-scope" style={{ "--accent": CORAL, "--accent-strong": CORAL, "--accent-foreground": "#ffffff", "--foreground": "#E55B3D" } as CSSProperties}>
      <ChipGroup
        label="Best way to reach you"
        multiple={false}
        value={v}
        onValueChange={(next) => { const x = next[0]; if (x) setV([x]); }}
        options={[
          { value: "either", label: "Either phone or email" },
          { value: "phone", label: "Phone" },
          { value: "email", label: "Email" },
          { value: "text", label: "Text message" },
          { value: "whatsapp", label: "WhatsApp" },
        ]}
      />
    </div>
  );
}

function CheckCardGroupDemo() {
  const [v, setV] = useState<string[]>(["beacon"]);
  const avatar = (letter: string) => (
    <span style={{ width: 36, height: 36, borderRadius: 9, background: "#F4F4F6", display: "grid", placeItems: "center", fontWeight: 700, color: "#8A7A72" }}>{letter}</span>
  );
  return (
    <div style={{ width: "100%" }}>
      <CheckCardGroup
        label="Pick a firm"
        value={v}
        onValueChange={setV}
        options={[
          { value: "beacon", label: "Beacon Mortgage Advice", description: "Whole-of-market, no broker fee.", leading: avatar("B") },
          { value: "harbor", label: "Harbor & Co Surveyors", description: "RICS HomeBuyer and building surveys.", leading: avatar("H") },
        ]}
      />
    </div>
  );
}

function ChoiceCardsDemo() {
  const [sel, setSel] = useState("freehold");
  const Card = ({ id, label, icon }: { id: string; label: string; icon: ReactNode }) => {
    const on = sel === id;
    return (
      <button type="button" onClick={() => setSel(id)} aria-pressed={on} style={{
        position: "relative", display: "flex", flexDirection: "column", alignItems: "center", gap: 6,
        padding: "12px 10px", borderRadius: 14, border: `1.5px solid ${on ? "transparent" : "rgba(26,29,41,0.14)"}`,
        background: on ? CORAL : "#fff", cursor: "pointer", color: on ? "#fff" : "#20242e", font: "inherit",
        boxShadow: on ? "none" : "0 1px 2px rgba(26,29,41,0.04)",
      }}>
        {on && (
          <span style={{ position: "absolute", top: 8, right: 8, width: 18, height: 18, borderRadius: 9, background: "#fff", color: "#E85A35", display: "grid", placeItems: "center", boxShadow: "0 1px 3px rgba(0,0,0,0.2)" }}>
            <svg width={11} height={11} viewBox="0 0 20 20" fill="none"><path d="m4 10.5 3.5 3.5L16 6" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" /></svg>
          </span>
        )}
        {icon}
        <span style={{ fontSize: 13.5, fontWeight: 600 }}>{label}</span>
      </button>
    );
  };
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, width: "100%" }}>
      <Card id="freehold" label="Freehold" icon={<House size={22} weight="regular" />} />
      <Card id="leasehold" label="Leasehold" icon={<NotePencil size={22} weight="regular" />} />
    </div>
  );
}

/* Shared Play / Reset controls for the animated specimens. Play runs the
   animation through every stage; Reset returns it to the start. */
function DemoControls({ onPlay, onReset, playing }: { onPlay: () => void; onReset: () => void; playing: boolean }) {
  const btn: CSSProperties = { fontSize: 12, fontWeight: 600, padding: "6px 13px", borderRadius: 8, border: "1px solid rgba(23,23,30,0.14)", background: "#ffffff", color: "#20242E", cursor: "pointer", transition: "border-color 0.12s ease" };
  return (
    <div style={{ display: "flex", gap: 8, marginTop: 16, justifyContent: "center" }}>
      <button type="button" onClick={onPlay} disabled={playing} style={{ ...btn, opacity: playing ? 0.45 : 1, cursor: playing ? "default" : "pointer" }}>{playing ? "Playing…" : "▶ Play"}</button>
      <button type="button" onClick={onReset} style={btn}>Reset</button>
    </div>
  );
}

/* Step progress — milestone circles on a track: each shows its number, then a
   drawn check once reached, with the connector filling coral. */
function StepProgressDemo() {
  const [step, setStep] = useState(1); // 1 or 2
  const [playing, setPlaying] = useState(false);
  const timer = useRef<number | null>(null);
  const clear = () => { if (timer.current) { window.clearTimeout(timer.current); timer.current = null; } };
  useEffect(() => clear, []);
  const play = () => {
    clear(); setStep(1); setPlaying(true);
    timer.current = window.setTimeout(() => { setStep(2); setPlaying(false); }, 850);
  };
  const reset = () => { clear(); setPlaying(false); setStep(1); };
  return (
    <div style={{ width: "100%", maxWidth: 320, margin: "0 auto" }}>
      <p style={{ margin: "0 0 10px", textAlign: "center", fontSize: 12, fontWeight: 500, letterSpacing: "-0.005em", color: "rgba(45,24,16,0.62)" }}>{step === 1 ? "Your details" : "Set up your agency"}</p>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div style={{ flex: 1, height: 2, borderRadius: 2, background: CORAL }} />
        <div style={{ flex: 1, height: 2, borderRadius: 2, background: step >= 2 ? CORAL : "rgba(32,36,46,0.14)", transition: "background 0.4s ease" }} />
      </div>
      <DemoControls onPlay={play} onReset={reset} playing={playing} />
    </div>
  );
}

/* Welcome modal, step 1 — rendered from the real shared styles (welcome-steps-styles.ts)
   so the canonical entry is the shipped modal, not a copy. Respects the DS theme. */
const WELCOME_FEATURES: { Icon: typeof House; t: string; d: string }[] = [
  { Icon: House, t: "Add a sale. We’ll take it from there.", d: "We’ll map out the journey from offer accepted to completion and keep track of what needs to happen next." },
  { Icon: BellRinging, t: "Let us do the chasing", d: "Buyers, sellers and solicitors are automatically followed up for updates, so you don’t have to keep picking up the phone." },
  { Icon: WarningCircle, t: "Know what needs you", d: "If something’s holding a sale up or needs your attention, we’ll bring it to the surface." },
  { Icon: Eye, t: "Keep clients in the loop", d: "Buyers and sellers can follow their sale from their own portal, with updates along the way." },
];
function WelcomeModalStep1({ theme }: { theme: "light" | "dark" }) {
  return (
    <div style={{ display: "flex", justifyContent: "center", padding: "6px 0" }}>
      <style dangerouslySetInnerHTML={{ __html: WELCOME_STEPS_CSS }} />
      <div className="pw-card" data-pw-theme={theme} style={{ width: 460, maxWidth: "100%", animation: "none", borderRadius: 16 }}>
        <button className="pw-close" aria-label="Close"><X size={14} weight="bold" /></button>
        <div className="pw-col" style={{ padding: "32px 36px 28px" }}>
          <div className="pw-dots"><span className="pw-dot on" /><span className="pw-dot" /><span className="pw-dot" /></div>
          <div className="pw-stepbody">
            <h2 className="pw-title">Welcome to TSP, Ellis.</h2>
            <p className="pw-lede">Your workspace is ready. Here&rsquo;s how TSP makes progression easier, then we&rsquo;ll get your first sale set up.</p>
            <ul className="pw-points pw-badges">
              {WELCOME_FEATURES.map((f) => (
                <li key={f.t}>
                  <span className="pw-chip"><f.Icon size={20} weight="regular" /></span>
                  <span><span className="pw-pt-t">{f.t}</span><span className="pw-pt-d">{f.d}</span></span>
                </li>
              ))}
            </ul>
            <div className="pw-foot">
              <button className="pw-ghost">Skip for now</button>
              <button className="pw-cta">Next: Choose your chases <ArrowRight size={18} weight="bold" /></button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* Step dots — the modal's progress indicator: small dots, the active one widens
   to a coral pill. (components/agent/welcome-steps-styles.ts .pw-dots). */
function StepDotsDemo() {
  const [at, setAt] = useState(1);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, alignItems: "center" }}>
      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
        {[0, 1, 2].map((n) => (
          <button key={n} onClick={() => setAt(n)} aria-label={`Step ${n + 1}`} style={{ border: 0, padding: 0, cursor: "pointer", background: "transparent" }}>
            <span style={{ display: "block", height: 6, width: n === at ? 20 : 6, borderRadius: 999, background: n === at ? CORAL : "rgba(45,24,16,0.14)", transition: "all 220ms ease" }} />
          </button>
        ))}
      </div>
      <span style={{ fontSize: 11, color: "rgba(45,24,16,0.45)" }}>Click a dot</span>
    </div>
  );
}

/* Preference row — label + description paired with a LiquidToggle, grouped in a
   bordered card (the modal's chase settings). */
function PreferenceRowsDemo() {
  const rows = [
    { t: "Client chases", d: "When something’s waiting on a buyer or seller, we’ll ask them to confirm it and follow up if needed." },
    { t: "Weekly client updates", d: "Your buyers and sellers get a simple weekly update, without you having to write a thing." },
  ];
  const [on, setOn] = useState<boolean[]>([true, false]);
  return (
    <div style={{ width: "100%", border: "1px solid rgba(45,24,16,0.10)", borderRadius: 14, overflow: "hidden" }}>
      {rows.map((r, i) => (
        <div key={r.t} style={{ display: "flex", gap: 12, alignItems: "flex-start", padding: 15, background: "#fff", borderTop: i === 0 ? "0" : "1px solid rgba(45,24,16,0.10)" }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", fontSize: 13.8, fontWeight: 600, color: "#2D1810", letterSpacing: "-0.2px" }}>{r.t}</span>
            <span style={{ display: "block", marginTop: 3, fontSize: 12.5, lineHeight: 1.45, color: "rgba(45,24,16,0.62)" }}>{r.d}</span>
          </div>
          <LiquidToggle checked={on[i]} onChange={(v) => setOn((p) => p.map((x, j) => (j === i ? v : x)))} width={38} height={22} color={CORAL} aria-label={r.t} />
        </div>
      ))}
    </div>
  );
}

/* Password strength — a FAITHFUL mirror of components/auth/PasswordStrength.tsx.
   The real meter fills by background-color (bars are always full width), not a
   scaleX grow, with `transition: background 0.2s ease`. Four score levels only
   (Weak → Strong); the real component is hidden below 10 chars. Play steps the
   score 1 → 4 exactly as typing would. */
const PW_LEVELS = [
  { word: "Weak", score: 1, color: "#D9682F" },
  { word: "Fair", score: 2, color: "#E0942E" },
  { word: "Good", score: 3, color: "#6FA03A" },
  { word: "Strong", score: 4, color: "#2F9E6B" },
];
function PasswordStrengthBarDemo() {
  const [level, setLevel] = useState(0); // index into PW_LEVELS (0 = Weak)
  const [playing, setPlaying] = useState(false);
  const timer = useRef<number | null>(null);
  const clear = () => { if (timer.current) { window.clearInterval(timer.current); timer.current = null; } };
  useEffect(() => clear, []);
  const play = () => {
    clear(); setLevel(0); setPlaying(true);
    let n = 0;
    timer.current = window.setInterval(() => {
      n += 1; setLevel(n);
      if (n >= PW_LEVELS.length - 1) { clear(); setPlaying(false); }
    }, 560);
  };
  const reset = () => { clear(); setPlaying(false); setLevel(0); };
  const lv = PW_LEVELS[level];
  return (
    <div style={{ width: "100%" }}>
      {/* Mirrors the real markup: gap 12, bars gap 4 / height 4, word 12px/600/minWidth 48. */}
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ display: "flex", gap: 4, flex: 1 }}>
          {[1, 2, 3, 4].map((i) => (
            <div key={i} style={{ flex: 1, height: 4, borderRadius: 2, background: i <= lv.score ? lv.color : "rgba(61,31,14,0.12)", transition: "background 0.2s ease" }} />
          ))}
        </div>
        <span style={{ fontSize: 12, fontWeight: 600, color: lv.color, minWidth: 48, textAlign: "right" }}>{lv.word}</span>
      </div>
      <DemoControls onPlay={play} onReset={reset} playing={playing} />
    </div>
  );
}

/* ── Foundations — measured from design/tokens.ts (the authoritative token
   mirror, DoD-locked). Not invented. ───────────────────────────────────── */
const T_INK = "#2D1810";
const T_MUTED = "rgba(45,24,16,0.55)";
const MONO = "var(--font-geist-mono, ui-monospace, monospace)";

const TYPE_LEVELS: { name: string; px: number; weight: number; w: string }[] = [
  { name: "Display", px: 32, weight: 600, w: "semibold" },
  { name: "Heading 1", px: 28, weight: 600, w: "semibold" },
  { name: "Heading 2", px: 22, weight: 600, w: "semibold" },
  { name: "Heading 3", px: 17, weight: 600, w: "semibold" },
  { name: "Heading 4", px: 15, weight: 600, w: "semibold" },
  { name: "Body", px: 14, weight: 400, w: "regular" },
  { name: "Body small", px: 13, weight: 400, w: "regular" },
  { name: "Caption", px: 12, weight: 500, w: "medium" },
  { name: "Micro", px: 11, weight: 500, w: "medium" },
];
function TypeScaleSpec() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {TYPE_LEVELS.map((l) => (
        <div key={l.name} style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 20 }}>
          <span style={{ fontSize: l.px, fontWeight: l.weight, color: T_INK, letterSpacing: "-0.01em", lineHeight: 1.2 }}>{l.name}</span>
          <code style={{ fontSize: 11, color: T_MUTED, whiteSpace: "nowrap", fontFamily: MONO }}>{l.px}px · {l.w}</code>
        </div>
      ))}
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 20 }}>
        <span style={{ fontSize: 10, fontWeight: 600, color: "#7A4A2E", textTransform: "uppercase", letterSpacing: "0.05em" }}>Eyebrow</span>
        <code style={{ fontSize: 11, color: T_MUTED, whiteSpace: "nowrap", fontFamily: MONO }}>10px · semibold · 0.05em</code>
      </div>
    </div>
  );
}
function Swatch({ name, hex }: { name: string; hex: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <span style={{ width: 34, height: 34, borderRadius: 9, background: hex, flex: "none", boxShadow: "inset 0 0 0 1px rgba(0,0,0,0.08)" }} />
      <div style={{ display: "flex", flexDirection: "column", lineHeight: 1.35 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: T_INK }}>{name}</span>
        <code style={{ fontSize: 11, color: T_MUTED, fontFamily: MONO }}>{hex}</code>
      </div>
    </div>
  );
}
function SwatchGrid({ items }: { items: [string, string][] }) {
  return <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 14 }}>{items.map(([n, h]) => <Swatch key={n} name={n} hex={h} />)}</div>;
}

/* Button variant matrix — every variant (primary/secondary/ghost/outline/danger)
   at every size (xs/sm/md/lg), icon mode, the three states, and a gallery of the
   real CTA labels used across the agent app. Lets the gallery step through the
   full Button surface, not one example. (Function declarations hoist, so the
   button-primary entry below can reference these.) */
function renderBtnSizes(variant: ButtonVariant, coralize: boolean) {
  const coral = coralize ? ({ "--foreground": CORAL, "--background": "#ffffff" } as CSSProperties) : undefined;
  return (
    <Stage>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        {(["xs", "sm", "md", "lg"] as const).map((sz) => (
          <Button key={sz} type="button" variant={variant} size={sz} style={coral}>{sz.toUpperCase()}</Button>
        ))}
      </div>
    </Stage>
  );
}
function renderBtnIcons() {
  return (
    <Stage>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        {(["xs", "sm", "md", "lg"] as const).map((sz) => (
          <Button key={sz} type="button" variant="secondary" size={sz} icon aria-label={`Add (${sz})`}><Plus weight="bold" /></Button>
        ))}
      </div>
    </Stage>
  );
}
function renderBtnState(which: "default" | "loading" | "disabled") {
  const coral = { "--foreground": CORAL, "--background": "#ffffff" } as CSSProperties;
  const label = which === "default" ? "Save changes" : which === "loading" ? "Saving" : "Save changes";
  return (
    <Stage>
      <Button type="button" variant="primary" size="md" style={coral} loading={which === "loading"} disabled={which === "disabled"}>{label}</Button>
    </Stage>
  );
}
// Every real, static button label across the agent app (Command Centre + portal +
// Boardwalk excluded), grouped by variant — inventoried from ~450 real usages.
// Primary almost always renders coral via a token override at the call site.
const BTN_REAL_LABELS: { variant: ButtonVariant; coral: boolean; heading: string; labels: string[] }[] = [
  { variant: "primary", coral: true, heading: "Primary (coral)", labels: ["Save", "Save changes", "Confirm", "Continue", "New sale", "Add a sale", "Add your first sale", "Add a new sale", "Add client", "Send", "Send invite", "Send update", "Send chase", "Send connection request", "Request to connect", "Assign a sale", "Accept", "Edit", "Create account", "Add contact", "Add note", "Chase", "Mark completed", "Create template", "Save template", "Change password", "Set up two-step verification", "Verify & turn on", "Explain it", "Open the example", "Open the demo", "Continue setup", "Connect my email", "Connect Outlook", "Save design", "Save script", "Save matches", "Bring in sale", "Add a preferred partner", "Add mortgage broker", "Add solicitor", "Reconnect the chain", "Continue to completion", "Yes, skip these", "Finish setting up billing", "Add a card to continue", "Add card", "Confirm add", "Clear filters", "Talk to our team", "Drop a memo of sale", "Open chain", "Save new date", "Confirm and log", "Replay walkthrough", "Create anyway", "Confirm exchange", "Generate message", "Yes, sign out", "Add a to-do", "Add review", "Invite a colleague", "Back to your dashboard", "Take me there", "Parse"] },
  { variant: "secondary", coral: false, heading: "Secondary (white / outline)", labels: ["Cancel", "Manage", "Check now", "Disconnect", "Request", "Try again", "Reset to default", "Reset to Sales Progressor", "Add a point", "View timeline", "View profile", "Withdraw request", "Withdraw", "Decline", "Enter code", "Test", "Copy codes", "Copy a link to share", "View all CRMs", "Show fewer", "Not available yet", "Show the banner again", "Restore sample issues", "Explore a demo sale", "See how it works", "View file", "View all steps", "Resend set-up link", "Copy set-up link", "Message", "View sales", "Request sent", "Done", "Save draft", "View existing file", "Update", "Reset", "OK", "Only some replies in", "Skip next send"] },
  { variant: "ghost", coral: false, heading: "Ghost (quiet)", labels: ["Cancel", "Dismiss", "Reset", "Back", "← Back", "Skip for now", "No chain needed", "Close", "Snooze all", "Resend", "Keep it", "Try again"] },
  { variant: "outline", coral: false, heading: "Outline (coral border + text)", labels: ["Edit email", "Reinstate"] },
  { variant: "danger", coral: false, heading: "Danger", labels: ["Turn off two-step verification", "Turn off", "Sign out of all devices", "Delete permanently"] },
];
function renderBtnLabels() {
  const coral = { "--foreground": CORAL, "--background": "#ffffff" } as CSSProperties;
  return (
    <Stage width={860}>
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        {BTN_REAL_LABELS.map((g) => (
          <div key={g.variant}>
            <p style={{ margin: "0 0 9px", fontSize: 11, fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase", color: T_MUTED }}>{g.heading} · {g.labels.length}</p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {g.labels.map((l) => <Button key={l} type="button" variant={g.variant} size="sm" style={g.coral ? coral : undefined}>{l}</Button>)}
            </div>
          </div>
        ))}
      </div>
    </Stage>
  );
}

/* SSO provider buttons — the real providers the login page offers. */
function renderSso(which: "google" | "microsoft" | "both") {
  return (
    <Stage>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {which !== "microsoft" ? <Button type="button" variant="secondary" size="lg" style={{ width: "100%" }}><GoogleIcon />Continue with Google</Button> : null}
        {which !== "google" ? <Button type="button" variant="secondary" size="lg" style={{ width: "100%" }}><MicrosoftIcon />Continue with Microsoft</Button> : null}
      </div>
    </Stage>
  );
}

/* Coral text link — the real forms it takes across the auth + app pages. */
function renderCoralLink(kind: "all" | "standalone" | "inline" | "arrow") {
  const hoverStyle = <style>{`.ds-wlink:hover{color:#E55B3D !important}.ds-arrowlink:hover{color:#E55B3D}.ds-arrowlink:hover .ds-arw{transform:translateX(3px)}`}</style>;
  const standalone = <a href="#" onClick={(e) => e.preventDefault()} className="ds-wlink" style={{ fontSize: 12, fontWeight: 500, color: CORAL, textDecoration: "none", transition: "color 0.12s ease", alignSelf: "flex-end" }}>Forgot password?</a>;
  const inline = (
    <p style={{ textAlign: "center", fontSize: 13, color: "#8A8A94", margin: 0 }}>
      New here? <a href="#" onClick={(e) => e.preventDefault()} className="ds-wlink" style={{ color: CORAL, fontWeight: 600, textDecoration: "none", transition: "color 0.12s ease" }}>Create an account</a>
    </p>
  );
  const arrow = (
    <a href="#" onClick={(e) => e.preventDefault()} className="ds-arrowlink" style={{ alignSelf: "center", color: CORAL, fontWeight: 600, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 4, transition: "color 0.15s ease" }}>
      Set up a progression business <span className="ds-arw" aria-hidden style={{ display: "inline-block", transition: "transform 0.15s ease" }}>→</span>
    </a>
  );
  return (
    <Stage>
      {hoverStyle}
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {(kind === "all" || kind === "standalone") ? standalone : null}
        {(kind === "all" || kind === "inline") ? inline : null}
        {(kind === "all" || kind === "arrow") ? arrow : null}
      </div>
    </Stage>
  );
}

/* Hub split-button — the real label actions it carries on a hub row. */
const SPLIT_ACTIONS = ["Take off hold", "Chase", "Mark done", "Put on hold"];
function renderSplitBtn(label: string) {
  return (
    <Stage width={240}>
      <div style={{ display: "inline-flex" }}>
        <button className={buttonClasses({ variant: "outline", size: "sm" })} style={{ gap: 5, borderTopRightRadius: 0, borderBottomRightRadius: 0 }}>{label}</button>
        <button className={buttonClasses({ variant: "outline", size: "sm" })} style={{ borderTopLeftRadius: 0, borderBottomLeftRadius: 0, borderLeft: "none", padding: "0 7px" }} aria-label="More"><CaretDown size={13} weight="bold" /></button>
      </div>
    </Stage>
  );
}

/* Back link — the real return labels it carries across the app. */
const BACK_LINKS = ["Back", "Back to chases", "Back to your dashboard"];
function renderBackLink(labels: string[]) {
  return (
    <Stage>
      <style>{`.ds-back{display:inline-flex;align-items:center;gap:6px;border:0;background:transparent;cursor:pointer;font:inherit;font-size:13.5px;font-weight:600;color:rgba(45,24,16,0.45);padding:6px 2px;transition:color .14s ease}.ds-back:hover{color:rgba(45,24,16,0.62)}`}</style>
      <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
        {labels.map((l) => <button key={l} type="button" className="ds-back"><ArrowLeft size={15} weight="bold" /> {l}</button>)}
      </div>
    </Stage>
  );
}

/* Icon button — the real icons the one circular icon-button carries across the app. */
const ICON_BTN_SET: { id: string; label: string; Ic: typeof X; sz1: number; sz2: number }[] = [
  { id: "close", label: "Close / dismiss", Ic: X, sz1: 14, sz2: 16 },
  { id: "edit", label: "Edit", Ic: PencilSimple, sz1: 14, sz2: 16 },
  { id: "copy", label: "Copy", Ic: CopyI2, sz1: 14, sz2: 16 },
  { id: "snooze", label: "Snooze", Ic: Clock, sz1: 14, sz2: 16 },
  { id: "more", label: "More actions", Ic: DotsI2, sz1: 16, sz2: 18 },
  { id: "remove", label: "Remove", Ic: Trash, sz1: 14, sz2: 16 },
];
function renderIconBtn(s: (typeof ICON_BTN_SET)[number], mode: "md" | "both") {
  const Ic = s.Ic;
  return (
    <Stage>
      <div style={{ display: "inline-flex", gap: 14, alignItems: "center" }}>
        {mode === "both" ? <button className="agent-icon-btn agent-icon-btn-sm" aria-label={`${s.label} (small)`}><Ic size={s.sz1} weight="bold" /></button> : null}
        <button className="agent-icon-btn agent-icon-btn-md" aria-label={s.label}><Ic size={s.sz2} weight="bold" /></button>
      </div>
    </Stage>
  );
}

const LOGIN_ENTRIES: ComponentEntry[] = [
  /* ── Foundations ──────────────────────────────────────────────────────── */
  {
    id: "brand-mark",
    name: "Brand mark & lockup",
    category: "iconography",
    status: "approved",
    summary: "The coral circle mark on its own, and the mark + TSP / SALES PROGRESSOR lockup used on the auth pages.",
    sources: [
      { path: "components/brand/BrandMark.tsx", note: "single source of truth for the mark" },
      { path: "app/login/page.tsx", note: "the lockup" },
    ],
    exceptions: [
      { title: "One logo used everywhere", detail: "Every page that shows the logo pulls from the same single image, so the sign-in, forgot-password and invite pages all show the identical, correct mark.", source: "components/brand/BrandMark.tsx", scope: "shared" },
      { title: "The logo is already round", detail: "We don't trim or round the logo ourselves. The image file is already a circle.", scope: "shared" },
    ],
    render: () => (
      <Stage width={420}>
        <div style={{ display: "flex", gap: 40, alignItems: "center", flexWrap: "wrap", justifyContent: "center" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
            <BrandMark size={38} />
            <span style={{ fontSize: 11, color: "rgba(32,36,46,0.45)" }}>Mark · 38px</span>
          </div>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
            <BrandMark size={38} />
            <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", lineHeight: 1 }}>
              <span style={{ fontSize: 20, fontWeight: 800, color: CORAL, letterSpacing: "0.02em" }}>TSP</span>
              <span style={{ fontSize: 9.5, fontWeight: 700, color: "#8A7A72", letterSpacing: "0.14em", marginTop: 3 }}>SALES PROGRESSOR</span>
            </span>
          </div>
        </div>
      </Stage>
    ),
  },
  {
    id: "type-auth",
    name: "Page title (coral accent stop)",
    category: "typography",
    status: "implemented",
    keywords: ["heading", "title", "h1", "welcome back", "coral stop", "full stop", "subtitle", "auth"],
    summary: "The canonical page heading (“Welcome back.”) — 28px / semibold / warm #2D1810 — with its coral accent stop over the muted subtitle. Now a reusable component (PageTitle): a trailing full stop renders coral, titles without one get no accent, and it inherits its parent's alignment.",
    sources: [
      { path: "components/ui/PageTitle.tsx", note: "the canonical component" },
      { path: "app/login/page.tsx", note: "the h1 + subtitle this was taken from (still inline; migrates to PageTitle on sign-off)" },
      { path: "components/claim/ClaimSignupForm.tsx", note: "first adopter" },
    ],
    exceptions: [
      { title: "The full stop is coral", detail: "When a heading ends in a full stop, that full stop is shown in coral as a brand touch. Headings without a full stop (like 'Create your account') don't get the coral.", source: "components/ui/PageTitle.tsx", scope: "shared" },
      { title: "Sign-in pages still spell it out by hand", detail: "The login, register, forgot and reset pages still write this heading the old way. Switching them over to the shared version is a quick follow-up and already has the go-ahead.", scope: "shared" },
    ],
    render: () => (
      <Stage>
        <PageTitle title="Welcome back." subtitle="Sign in to Sales Progressor" />
      </Stage>
    ),
  },
  {
    id: "divider-labeled",
    name: "Labelled divider",
    category: "borders",
    status: "approved",
    summary: "A hairline rule split by a quiet centred label (“or sign in with email”).",
    sources: [{ path: "components/login/WarmLoginForm.tsx", note: "SSO / email divider" }],
    render: () => (
      <Stage>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ flex: 1, height: 1, background: "rgba(32,36,46,0.10)" }} />
          <span style={{ fontSize: 11, color: "rgba(32,36,46,0.42)", whiteSpace: "nowrap" }}>or sign in with email</span>
          <div style={{ flex: 1, height: 1, background: "rgba(32,36,46,0.10)" }} />
        </div>
      </Stage>
    ),
  },

  /* ── Components ────────────────────────────────────────────────────────── */
  {
    id: "card-auth",
    name: "Card surface",
    category: "cards",
    status: "approved",
    summary: "The white auth card: 18px radius, hairline border, soft layered shadow.",
    sources: [{ path: "app/login/page.tsx", note: "the form card" }],
    render: () => (
      <div style={{ background: "#ffffff", borderRadius: 18, border: "1px solid rgba(23,23,30,0.06)", padding: "1.75rem", boxShadow: "0 18px 50px rgba(30,20,15,0.10), 0 4px 14px rgba(30,20,15,0.05)", width: "100%", maxWidth: 360 }}>
        <p style={{ margin: 0, fontSize: 13, color: "#8A8A94" }}>The surface the sign-in form sits on — radius 18px, border rgba(23,23,30,0.06), shadow 0 18px 50px / 0 4px 14px.</p>
      </div>
    ),
  },
  {
    id: "button-primary",
    name: "Buttons — primary, secondary, ghost",
    category: "buttons",
    status: "approved",
    summary: "The arc Button — the coral primary CTA (via token override), the white/outline secondary (theme-aware), and the quiet ghost. At the same size the ghost + secondary are the same height as the primary (lg = 48px), so they pair as peers in a footer.",
    variants: [
      { id: "primary-sizes", label: "Primary · xs / sm / md / lg", render: () => renderBtnSizes("primary", true) },
      { id: "secondary-sizes", label: "Secondary · xs / sm / md / lg (white / outline)", render: () => renderBtnSizes("secondary", false) },
      { id: "ghost-sizes", label: "Ghost · xs / sm / md / lg", render: () => renderBtnSizes("ghost", false) },
      { id: "outline-sizes", label: "Outline · xs / sm / md / lg (coral border + text)", render: () => renderBtnSizes("outline", false) },
      { id: "danger-sizes", label: "Danger · xs / sm / md / lg", render: () => renderBtnSizes("danger", false) },
      { id: "icon-sizes", label: "Icon · xs / sm / md / lg (square, label-less)", render: () => renderBtnIcons() },
      { id: "real-labels", label: "Every real label (primary / secondary / ghost / outline / danger)", render: () => renderBtnLabels() },
    ],
    states: [
      { id: "default", label: "Default", render: () => renderBtnState("default") },
      { id: "loading", label: "Loading", render: () => renderBtnState("loading") },
      { id: "disabled", label: "Disabled (empty fields)", render: () => renderBtnState("disabled") },
    ],
    sources: [
      { path: "components/arc/button/button.tsx", note: "the component" },
      { path: "components/login/WarmLoginForm.tsx", note: "coral primary" },
      { path: "app/register/RegisterForm.tsx", note: "ghost Back button" },
      { path: "components/agent/welcome-steps-styles.ts", note: "modal footer — ghost + primary at equal height" },
    ],
    exceptions: [
      { title: "The coral colour is set where it's used", detail: "This isn't a separate coral button. It's the normal button, simply told to be coral on the page where it appears, so there's only ever one button to look after.", source: "components/login/WarmLoginForm.tsx", scope: "specific" },
      { title: "Quiet and solid buttons line up", detail: "A button's height depends only on its size, not its style. So a quiet button and a solid one of the same size are exactly the same height (48px at large) and sit neatly side by side in a footer.", source: "components/arc/button/button.module.css", scope: "shared" },
      { title: "The secondary button suits light and dark", detail: "The secondary button is a clean white outline in light mode and a raised dark pill in dark mode. It's used across the agent empty-state screens for the main actions and the help-card buttons, with a coral arrow that slides along on hover.", source: "app/agent/styles/agent-system.css", scope: "shared" },
      { title: "Still keyboard-friendly while saving", detail: "While a button is saving it shows a spinner but you can still reach it with the keyboard. It only goes fully inactive when a form is genuinely empty, so you never lose your place.", scope: "shared" },
    ],
    render: () => {
      const coral = { "--foreground": CORAL, "--background": "#ffffff" } as CSSProperties;
      return (
        <Stage>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <Button type="button" variant="primary" size="lg" style={{ ...coral, width: "100%" }}>Continue</Button>
            <Button type="button" variant="primary" size="lg" loading style={{ ...coral, width: "100%" }}>Continue</Button>
            <Button type="button" variant="primary" size="lg" disabled style={{ ...coral, width: "100%" }}>Continue</Button>
            {/* Secondary — white fill, hairline outline, ink text (theme-aware). */}
            <Button type="button" variant="secondary" size="lg" style={{ width: "100%" }}>Secondary</Button>
            {/* Footer pairing — ghost + primary, both lg, equal height. */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <Button type="button" variant="ghost" size="lg">Skip for now</Button>
              <Button type="button" variant="primary" size="lg" style={coral}>Next</Button>
            </div>
            <Button type="button" variant="ghost" size="sm" style={{ width: "100%" }}>← Back</Button>
          </div>
        </Stage>
      );
    },
  },
  {
    id: "button-sso",
    name: "SSO / provider buttons",
    category: "buttons",
    status: "approved",
    summary: "Full-width secondary buttons carrying a provider icon + label (Google, Microsoft).",
    sources: [{ path: "components/login/WarmLoginForm.tsx", note: "Continue with Google / Microsoft" }],
    render: () => renderSso("both"),
    variants: [
      { id: "both", label: "Both providers", render: () => renderSso("both") },
      { id: "google", label: "Continue with Google", render: () => renderSso("google") },
      { id: "microsoft", label: "Continue with Microsoft", render: () => renderSso("microsoft") },
    ],
  },
  {
    id: "link-coral",
    name: "Coral text link",
    category: "buttons",
    status: "approved",
    keywords: ["orange", "coral", "arrow", "text link", "tertiary", "side door", "set up a progression business", "glide"],
    summary: "The coral inline text action — standalone (“Forgot password?”), inline (“Create an account”), and the arrow side-door link that glides on hover.",
    states: [{ id: "default", label: "Default" }, { id: "hover", label: "Hover → #E55B3D" }],
    sources: [
      { path: "components/login/WarmLoginForm.tsx", note: "forgot-password + create-account" },
      { path: "app/register/RegisterForm.tsx", note: "inline Terms/Privacy + arrow side-door link" },
    ],
    exceptions: [
      { title: "Links darken a little on hover", detail: "Coral links turn a slightly deeper coral when you hover over them. It's the same hover behaviour used for links across the app.", scope: "shared" },
      { title: "The arrow slides on hover", detail: "The arrow at the end of this link slides a few pixels to the right when you hover. It stays still for people who prefer reduced motion.", source: "app/register/RegisterForm.tsx", scope: "specific" },
    ],
    render: () => renderCoralLink("all"),
    variants: [
      { id: "all", label: "All three forms", render: () => renderCoralLink("all") },
      { id: "standalone", label: "Standalone (Forgot password?)", render: () => renderCoralLink("standalone") },
      { id: "inline", label: "Inline in a sentence (Create an account)", render: () => renderCoralLink("inline") },
      { id: "arrow", label: "Arrow side-door (glides on hover)", render: () => renderCoralLink("arrow") },
    ],
  },
  {
    id: "text-field",
    name: "Text field (LabelInput)",
    category: "text-inputs",
    status: "approved",
    keywords: ["label above", "top label", "backup code"],
    summary: "The label-in-the-field input that lifts on focus — email and password (with reveal) variants. Also the login's backup-code field. There is no separate “label above” variant: `label=` only overrides the floating label text.",
    variants: [{ id: "email", label: "Email" }, { id: "password", label: "Password (with eye)" }],
    states: [{ id: "rest", label: "Rest" }, { id: "focus", label: "Focus (label lifts)" }, { id: "filled", label: "Filled" }],
    sources: [
      { path: "components/ui/LabelInput.tsx", note: "the component" },
      { path: "components/login/WarmLoginForm.tsx", note: "email, password + backup code" },
    ],
    exceptions: [
      { title: "Email is tidied up automatically", detail: "When you click away from the email box, we trim off any spaces and make it all lower-case, so the same email always looks the same.", source: "components/login/WarmLoginForm.tsx", scope: "specific" },
      { title: "Password hide-and-show", detail: "Marking the field as a password gives it the little eye button to reveal what you've typed, and hides the characters by default.", source: "components/ui/LabelInput.tsx", scope: "shared" },
      { title: "The label text can change, its position can't", detail: "You can change the wording of the label that floats inside the field, but the label always sits inside, never above. The 6-digit authenticator code uses the separate code boxes, while backup codes use this field.", source: "components/ui/LabelInput.tsx", scope: "shared" },
      { title: "Coral highlight when you click in", detail: "The sign-in page asks this field to use coral, so the outline and the lifted label turn coral when selected, staying on-brand without changing the field itself.", scope: "specific" },
    ],
    render: () => (
      <Stage>
        <div style={{ display: "flex", flexDirection: "column", gap: 14, "--lbi-top": "0px" } as CSSProperties}>
          <LabelInput label="Email address" type="email" accent={CORAL} fullWidth />
          <LabelInput field="Password" accent={CORAL} fullWidth />
        </div>
      </Stage>
    ),
  },
  {
    id: "otp-input",
    name: "One-time-code input (OTP)",
    category: "text-inputs",
    status: "implemented",
    keywords: ["otp", "one-time code", "2fa", "totp", "authenticator", "pin", "code", "segmented", "six digit", "orange", "coral"],
    summary: "The six-slot segmented code field — one coral ring glides between slots, digits rise in, a paste fans across, and a wrong code shakes the row. Coral by token override; the component is untouched.",
    variants: [{ id: "numeric", label: "Numeric (default)" }, { id: "error", label: "Error (shake)" }],
    states: [{ id: "empty", label: "Empty" }, { id: "focus", label: "Focused (ring)" }, { id: "filled", label: "Filled" }, { id: "invalid", label: "Invalid" }],
    sources: [
      { path: "components/arc/otp-input/otp-input.tsx", note: "the component (vendored, arc)" },
      { path: "components/login/WarmLoginForm.tsx", note: "2FA code entry" },
    ],
    exceptions: [
      { title: "Coral colour set where it's used", detail: "This control comes from an outside library with a red highlight by default. We simply tell it to use coral on our pages, rather than making our own copy of it.", scope: "specific" },
      { title: "Numbers only, so not for backup codes", detail: "This grid only accepts digits. Backup codes mix letters and numbers, so those use the plain text field instead (see the two-factor step).", source: "components/login/WarmLoginForm.tsx", scope: "specific" },
    ],
    render: () => (
      <Stage>
        <div className="arc-scope" style={{ "--accent": CORAL, "--accent-strong": CORAL, "--accent-subtle": "rgba(255,107,74,0.08)" } as CSSProperties}>
          <OtpInput label="Code" length={6} inputMode="numeric" />
        </div>
      </Stage>
    ),
  },
  {
    id: "cookie-banner",
    name: "Cookie consent banner",
    category: "notifications",
    status: "approved",
    summary: "The uiarc consent surface — one card that morphs bar → preferences → reopen button — wired to our consent store. Interactive: try “Manage”.",
    sources: [
      { path: "components/arc/cookie-consent/cookie-consent.tsx", note: "the component (uiarc, MIT)" },
      { path: "components/analytics/CookieConsentBanner.tsx", note: "our wiring — consent store, white-label, categories" },
    ],
    exceptions: [
      { title: "Only the cookies we really use", detail: "We only ask about Essential and Analytics cookies, not the extra Preferences or Marketing options the library ships with, because we don't use those. Asking permission for cookies you don't actually use breaks the UK rules.", source: "components/analytics/CookieConsentBanner.tsx", scope: "specific" },
      { title: "Saying no is as easy as saying yes", detail: "The 'Essential only' choice sits right next to 'Accept all' and looks just as prominent, so turning cookies down is no harder than accepting them, as the rules require.", scope: "shared" },
      { title: "It actually saves your choice", detail: "When you pick an option, we record it, remember it for next time, and keep an audit trail. The banner is hidden on the white-label Boardwalk and public form pages.", source: "components/analytics/CookieConsentBanner.tsx", scope: "specific" },
    ],
    render: () => (
      <div className="arc-scope" style={{ position: "relative", width: "100%", minHeight: 300, borderRadius: 14, overflow: "hidden", border: "1px solid rgba(23,23,30,0.08)", background: "#f3f0ee" }}>
        <CookieConsent
          strategy="absolute"
          position="bottom"
          showReopenButton={false}
          categories={[{ id: "necessary", label: "Essential", description: "Sign-in, session state and security. The site can't work without these.", required: true }, { id: "analytics", label: "Analytics", description: "Helps us understand product usage. PostHog (EU-hosted), aggregate only. No cross-site tracking." }]}
          defaultValue={null}
          onChange={() => {}}
          policy={{ label: "Cookie policy", href: "#" }}
          labels={{ message: "Essential cookies keep you signed in. Analytics cookies (optional) help us improve the product.", customize: "Manage", acceptAll: "Accept all", rejectAll: "Essential only", save: "Save preferences", preferencesTitle: "Manage cookies", preferencesDescription: "Choose which optional cookies we can use. You can change this any time.", reopen: "Cookie settings", alwaysOn: "Always on", close: "Close" }}
        />
      </div>
    ),
  },
  {
    id: "trust-row",
    name: "Trust row",
    category: "badges",
    status: "approved",
    summary: "Three quiet trust signals under the card — SSL encrypted · GDPR compliant · UK data.",
    sources: [{ path: "app/login/page.tsx", note: "below the card" }],
    render: () => (
      <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap", justifyContent: "center" }}>
        {["SSL encrypted", "GDPR compliant", "UK data"].map((item, i, arr) => (
          <span key={item} style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <span style={{ fontSize: 11, color: "rgba(32,36,46,0.45)" }}>{item}</span>
            {i < arr.length - 1 && <span style={{ fontSize: 11, color: "rgba(32,36,46,0.22)" }}>·</span>}
          </span>
        ))}
      </div>
    ),
  },
  {
    id: "auth-2fa-stage",
    name: "Two-factor (authenticator) stage",
    category: "authentication",
    status: "implemented",
    keywords: ["2fa", "totp", "mfa", "authenticator", "otp", "one-time code", "verify code", "backup code", "second stage"],
    summary: "The login's second stage for accounts with 2FA — the six-slot OTP code field (coral), its helper, a Verify code button, a back link, and a link to switch to a backup code. Auto-submits the moment the sixth digit lands.",
    sources: [{ path: "components/login/WarmLoginForm.tsx", note: "stage === \"totp\"" }],
    states: [{ id: "entering", label: "Entering code" }, { id: "error", label: "Wrong code → shake + inline error" }],
    exceptions: [
      { title: "Code boxes for the app code, text box for backup codes", detail: "Authenticator codes are six digits, so they use the six little boxes. Backup codes mix letters and numbers and don't fit those boxes, so a 'Use a backup code' link swaps in a normal text field. Both do the same thing when you submit.", source: "components/login/WarmLoginForm.tsx", scope: "specific" },
      { title: "Submits itself on the last digit", detail: "As soon as you type the sixth digit it goes through on its own, without waiting for you to press the button. The button stays for the backup-code route and as a backstop.", scope: "specific" },
      { title: "Going back keeps your email", detail: "The Back link clears the code and any error and returns you to the password step, but it keeps the email you already typed.", source: "components/login/WarmLoginForm.tsx", scope: "specific" },
    ],
    render: () => {
      const coral = { "--foreground": CORAL, "--background": "#ffffff" } as CSSProperties;
      return (
        <Stage>
          <div className="arc-scope" style={{ "--accent": CORAL, "--accent-strong": CORAL, "--accent-subtle": "rgba(255,107,74,0.08)" } as CSSProperties}>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <OtpInput label="Authenticator code" length={6} inputMode="numeric" description="Enter the 6-digit code from your authenticator app." />
              <Button type="button" variant="primary" size="lg" style={{ ...coral, width: "100%" }}>Verify code</Button>
              <button type="button" style={{ alignSelf: "flex-start", background: "none", border: "none", padding: 0, cursor: "pointer", fontSize: 11, color: CORAL, fontWeight: 500 }}>Use a backup code instead</button>
            </div>
          </div>
        </Stage>
      );
    },
  },
];

/* Second batch — captured from the REGISTER page (app/register/RegisterForm.tsx).
   Only the elements the login page didn't already cover. */
const REGISTER_ENTRIES: ComponentEntry[] = [
  {
    id: "step-progress",
    name: "Step progress",
    category: "progress",
    status: "implemented",
    summary: "Two milestone circles on a track — circle 1 ticks when you reach step 2, circle 2 ticks as the account is created, the connector filling coral between. Live on register. Play to advance.",
    states: [{ id: "upcoming", label: "Upcoming (number)" }, { id: "active", label: "Active (coral ring)" }, { id: "ticked", label: "Ticked (check)" }],
    sources: [{ path: "app/register/RegisterForm.tsx", note: "the sign-up milestone track" }],
    render: () => <Stage><StepProgressDemo /></Stage>,
  },
  {
    id: "password-strength",
    name: "Password strength meter",
    category: "progress",
    status: "implemented",
    summary: "The four-bar meter with the strength word at the end. Bars fill by background-colour (0.2s ease) — always full width, not a growing bar. Four levels: Weak → Fair → Good → Strong. Play to run through them.",
    states: [{ id: "weak", label: "Weak (#D9682F)" }, { id: "fair", label: "Fair (#E0942E)" }, { id: "good", label: "Good (#6FA03A)" }, { id: "strong", label: "Strong (#2F9E6B)" }],
    sources: [{ path: "components/auth/PasswordStrength.tsx", note: "the component — four bars, warm palette" }],
    exceptions: [
      { title: "Bars change colour, they don't grow", detail: "Each bar is always full width and simply changes colour from grey to its strength colour over a fifth of a second. The bars never stretch or grow, and this demo copies that exactly.", source: "components/auth/PasswordStrength.tsx", scope: "shared" },
      { title: "Only shows once you've typed 10 characters", detail: "The meter stays hidden until the password is at least 10 characters long. Before that, the register page shows an 'At least 10 characters required' note instead, so there's no 'too short' bar.", source: "app/register/RegisterForm.tsx", scope: "specific" },
    ],
    render: () => <Stage><PasswordStrengthBarDemo /></Stage>,
  },
  {
    id: "checkbox",
    name: "Checkbox",
    category: "toggles",
    status: "implemented",
    summary: "The canonical checkbox — the uiarc arc Checkbox (Radix), coral fill, the check draws + morphs on toggle. Live on register. (Click to toggle.)",
    states: [{ id: "unchecked", label: "Unchecked" }, { id: "checked", label: "Checked" }, { id: "indeterminate", label: "Indeterminate" }],
    sources: [{ path: "components/arc/checkbox/checkbox.tsx", note: "the component (uiarc, MIT)" }, { path: "app/register/RegisterForm.tsx", note: "terms checkbox" }],
    exceptions: [{ title: "Coral fill with a white tick", detail: "We tell the standard checkbox to fill coral with a white tick when ticked, rather than building our own. This replaced an older hand-made box and tick.", scope: "specific" }],
    render: () => <Stage><TermsCheckboxDemo /></Stage>,
  },
  {
    id: "radio-group",
    name: "Radio group",
    category: "toggles",
    status: "approved",
    summary: "The role chooser — one flat-coral highlight slides between options. (Click a row.)",
    sources: [
      { path: "components/arc/radio-group/radio-group.tsx", note: "the component" },
      { path: "app/register/RegisterForm.tsx", note: "role selection" },
    ],
    exceptions: [{ title: "One highlight that slides between options", detail: "A single coral highlight glides to whichever option you pick, with the dot springing in, and the rows and text never change size. We flattened an older gradient look so this coral matches the main button exactly.", source: "components/arc/radio-group/radio-group.module.css", scope: "shared" }],
    render: () => <Stage><RoleRadioDemo /></Stage>,
  },
];

/* Foundations — the type scale + colour ramps everything aligns to. Measured
   from design/tokens.ts; divergences (auth cool ink + 800 weight, the amber
   hint) are recorded on each entry as protected differences to reconcile. */
const FOUNDATION_ENTRIES: ComponentEntry[] = [
  {
    id: "type-scale",
    name: "Type scale",
    category: "typography",
    status: "approved",
    summary: "The canonical sizes from design/tokens.ts — Display → Eyebrow, in Geist. Sizes are system; weights follow the 400 / 500 / 600 ramp.",
    sources: [
      { path: "design/tokens.ts", note: "the authoritative token mirror" },
      { path: "app/agent/styles/agent-system.css", note: "--agent-text-* at runtime" },
    ],
    render: () => <Stage width={560}><TypeScaleSpec /></Stage>,
  },
  {
    id: "text-colours",
    name: "Text colours",
    category: "colour",
    status: "approved",
    summary: "The text ramp (agent app, design/tokens.ts) — primary, secondary, tertiary, muted, disabled, on-coral.",
    sources: [{ path: "design/tokens.ts" }],
    render: () => <Stage width={520}><SwatchGrid items={[["Primary", "#2D1810"], ["Secondary", "#5A3A28"], ["Tertiary", "#7A4A2E"], ["Muted", "rgba(45,24,16,0.55)"], ["Disabled", "rgba(45,24,16,0.35)"], ["On coral", "#FFFFFF"]]} /></Stage>,
  },
  {
    id: "status-colours",
    name: "Status & semantic colours",
    category: "colour",
    status: "approved",
    summary: "Success, warning, danger, info, snoozed — and the hint text they drive (.agent-helper-error / -warning / -ok).",
    sources: [
      { path: "design/tokens.ts" },
      { path: "app/agent/styles/agent-system.css", note: ".agent-helper-* classes" },
    ],
    render: () => (
      <Stage width={560}>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <SwatchGrid items={[["Success", "#1F8A4A"], ["Warning", "#C97D1A"], ["Danger", "#C73E3E"], ["Info", "#3D7AB8"], ["Snoozed", "#7E22CE"]]} />
          <div style={{ borderTop: "1px solid rgba(45,24,16,0.08)", paddingTop: 14, display: "flex", flexDirection: "column", gap: 7 }}>
            <p style={{ fontSize: 12, color: "#C97D1A", fontWeight: 500, margin: 0 }}>At least 10 characters required</p>
            <p style={{ fontSize: 12, color: "#C73E3E", fontWeight: 500, margin: 0 }}>That doesn’t look like a valid email</p>
            <p style={{ fontSize: 12, color: "#1F8A4A", fontWeight: 500, margin: 0 }}>Looks good</p>
          </div>
        </div>
      </Stage>
    ),
  },
  {
    id: "coral-ramp",
    name: "Coral / brand ramp",
    category: "colour",
    status: "approved",
    summary: "The coral identity ramp from design/tokens.ts — the accent everything shares.",
    sources: [{ path: "design/tokens.ts" }],
    render: () => <Stage width={560}><SwatchGrid items={[["Coral", "#FF8A65"], ["Coral deep", "#FF6B4A"], ["Coral darker", "#E55B3D"], ["Coral light", "#FFB18F"], ["Coral pale", "#FFD4C2"]]} /></Stage>,
  },
];

/* Gap states — surfaced by the audit. PROPOSED (not yet in production): the
   invalid-email error awaits string confirmation; the loading states await the
   /dev comparison (app/dev/components/compare/loading-states). */
const GAP_ENTRIES: ComponentEntry[] = [
  {
    id: "toggle",
    name: "Toggle / Switch",
    category: "toggles",
    status: "approved",
    summary: "The canonical toggle — LiquidToggle (controlled, sizeable), used across the app's settings AND now the cookie banner. Click it.",
    sources: [{ path: "components/ui/LiquidToggle.tsx", note: "the canonical, app-wide" }, { path: "components/arc/cookie-consent/cookie-consent.tsx", note: "reconciled to LiquidToggle" }],
    exceptions: [{ title: "Sorted: the cookie banner now uses the same toggle", detail: "We replaced the cookie banner's own on/off switch with this one, so the whole app uses a single toggle. Still to do: the banner's close and reopen buttons are the library's defaults, as we don't yet have our own agreed close button to match them to.", source: "components/arc/cookie-consent/cookie-consent.tsx", scope: "specific" }],
    render: () => <Stage><div style={{ display: "flex", gap: 16, alignItems: "center" }}><LiquidToggleDemo /><span style={{ fontSize: 13, color: "#5A3A28" }}>Analytics cookies</span></div></Stage>,
  },
  {
    id: "field-error-email",
    name: "Invalid-email error",
    category: "empty-error",
    status: "implemented",
    summary: "Live on login + register — a badly-formatted email shows “Enter a valid email address” on blur, with a danger ring + message.",
    sources: [
      { path: "components/login/WarmLoginForm.tsx", note: "no inline validation today" },
      { path: "app/register/RegisterForm.tsx", note: "emailValid computed but no message shown" },
    ],
    render: () => (
      <Stage>
        <style>{`.ds-emailerr .lbi-ring path{stroke:#C73E3E}`}</style>
        <div className="ds-emailerr" style={{ display: "flex", flexDirection: "column", gap: 6, "--lbi-top": "0px" } as CSSProperties}>
          <LabelInput label="Email address" type="email" accent="#C73E3E" fullWidth />
          <p style={{ fontSize: 12, color: "#C73E3E", fontWeight: 500, margin: 0 }}>Enter a valid email address</p>
        </div>
      </Stage>
    ),
  },
  {
    id: "loading-states",
    name: "Loading states",
    category: "loading",
    status: "implemented",
    summary: "Live on login — the pressed SSO button now spins (same feedback as the primary CTA), instead of just greying out.",
    sources: [{ path: "components/login/WarmLoginForm.tsx", note: "SSO buttons disable with no spinner" }],
    render: () => {
      const coral = { "--foreground": CORAL, "--background": "#ffffff" } as CSSProperties;
      return (
        <Stage>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <Button type="button" variant="secondary" size="lg" loading style={{ width: "100%" }}>Continue with Google</Button>
            <Button type="button" variant="primary" size="lg" loading style={{ ...coral, width: "100%" }}>Signing in…</Button>
          </div>
        </Stage>
      );
    },
  },
];

/* Completeness sweep of the auth pages (the standard) — the elements that were
   still missing: the error banner, the close (X), field hints, and the motion
   tokens foundation. */
const MOTION_DURATIONS: [string, string, string][] = [
  ["Fast", "150ms", "hover, small UI"],
  ["Base", "200ms", "most transitions"],
  ["Slow", "300ms", "larger moves"],
  ["Dropdown", "120ms", "menus"],
  ["Modal / drawer", "280ms", "spring overshoot entry"],
  ["Bloom (page in)", "520ms", "page entrance"],
];
const AUTH_COMPLETION_ENTRIES: ComponentEntry[] = [
  {
    id: "motion-tokens",
    name: "Motion tokens",
    category: "motion",
    status: "approved",
    summary: "The canonical durations + easings from design/tokens.ts. Everything on the auth pages (label lift, button spinner, stepper fill, cookie morph) draws from these.",
    sources: [{ path: "design/tokens.ts", note: "motion" }],
    render: () => (
      <Stage width={520}>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {MOTION_DURATIONS.map(([n, v, u]) => (
            <div key={n} style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 16 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: T_INK }}>{n}</span>
              <code style={{ fontSize: 11, color: T_MUTED, fontFamily: MONO, whiteSpace: "nowrap" }}>{v} · {u}</code>
            </div>
          ))}
          <div style={{ borderTop: "1px solid rgba(45,24,16,0.08)", paddingTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
            <code style={{ fontSize: 11, color: T_MUTED, fontFamily: MONO }}>standard · cubic-bezier(0.4, 0, 0.2, 1)</code>
            <code style={{ fontSize: 11, color: T_MUTED, fontFamily: MONO }}>spring overshoot · cubic-bezier(0.34, 1.56, 0.64, 1)</code>
            <code style={{ fontSize: 11, color: T_MUTED, fontFamily: MONO }}>enter · cubic-bezier(0.22, 1, 0.36, 1)</code>
          </div>
        </div>
      </Stage>
    ),
  },
  {
    id: "inline-alert",
    name: "Inline alert / error banner",
    category: "notifications",
    status: "approved",
    summary: "The inline message shown for a form-level error (“Incorrect email or password”). Aligned to the semantic danger token — bordered, not washed.",
    sources: [{ path: "components/login/WarmLoginForm.tsx" }, { path: "app/register/RegisterForm.tsx" }],
    exceptions: [{ title: "Red text and border, not a red fill", detail: "The error uses our standard red on a white background with a thin red border and a small warning icon, rather than filling the whole panel with colour. This follows the rule against tinted fills and replaced an older peach-coloured panel.", scope: "shared" }],
    render: () => (
      <Stage>
        <div role="alert" style={{ display: "flex", alignItems: "center", gap: 8, padding: "9px 12px", borderRadius: 8, border: "1px solid rgba(199,62,62,0.30)", background: "#fff" }}>
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true" style={{ flex: "none" }}>
            <circle cx="8" cy="8" r="6.6" stroke="#C73E3E" strokeWidth="1.3" />
            <path d="M8 4.7v4" stroke="#C73E3E" strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="8" cy="11" r="0.5" fill="#C73E3E" stroke="#C73E3E" strokeWidth="0.6" />
          </svg>
          <span style={{ fontSize: 12.5, color: "#C73E3E", fontWeight: 500 }}>Incorrect email or password.</span>
        </div>
      </Stage>
    ),
  },
  {
    id: "close-button",
    name: "Cookie panel close (X) — cross-surface",
    category: "buttons",
    status: "approved",
    conformance: "reimplementation",
    summary: "The cookie panel's own 32px round close X. It's a second implementation on purpose: the cookie banner shows on the marketing and sign-in pages too, where the agent app's icon-button styles aren't loaded, so it can't use the shared one. The welcome modals used to have their own copy of this as well, but they now use the canonical Icon button.",
    sources: [
      { path: "components/arc/cookie-consent/cookie-consent.tsx", note: "panel close (its own X, by design)" },
      { path: "components/arc/cookie-consent/cookie-consent.module.css", note: ".iconButton (32px, own tokens)" },
    ],
    exceptions: [{ title: "Separate on purpose (works on every page)", detail: "Unlike the canonical Icon button, this one has to work on the public marketing and sign-in pages, which don't load the agent app's styles. So it keeps its own self-contained version rather than sharing the canonical one. This is a justified exception, not a loose end to tidy.", scope: "specific" }],
    render: () => (
      <Stage width={220}>
        <style>{`.ds-close{display:grid;place-items:center;width:32px;height:32px;border-radius:999px;border:0;background:transparent;color:rgba(45,24,16,0.5);cursor:pointer;font-size:15px;transition:background .14s ease,color .14s ease}.ds-close:hover{background:rgba(45,24,16,0.07);color:#2D1810}`}</style>
        <button type="button" className="ds-close" aria-label="Close">✕</button>
      </Stage>
    ),
  },
  {
    id: "field-hint",
    name: "Field hints & validation",
    category: "empty-error",
    status: "approved",
    summary: "The small helper / warning / error lines under a field — the token colours in use.",
    sources: [{ path: "app/register/RegisterForm.tsx" }, { path: "components/login/WarmLoginForm.tsx" }],
    render: () => (
      <Stage>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <p style={{ fontSize: 12, color: "#C97D1A", fontWeight: 500, margin: 0 }}>At least 10 characters required</p>
          <p style={{ fontSize: 12, color: "#C73E3E", fontWeight: 500, margin: 0 }}>Enter a valid email address</p>
          <p style={{ fontSize: 12, color: "rgba(45,24,16,0.55)", margin: 0 }}>We&rsquo;ll only use this to sign you in.</p>
        </div>
      </Stage>
    ),
  },
];

/* The remaining global foundations — measured from design/tokens.ts. These
   aren't page-specific, so there's no reason to leave them empty. */
const SPACE = [4, 8, 12, 16, 20, 24, 32, 40, 48];
const RADII: [string, number][] = [["sm", 6], ["md", 8], ["lg", 12], ["xl", 16], ["pill", 999]];
const SIZES: [string, number][] = [["sm", 32], ["base", 40], ["lg", 48]];
const ZLAYERS: [string, string][] = [["base", "0"], ["elevated", "10"], ["overlay", "100"], ["modal (default)", "50"], ["dropdown / raised modal", "1500"], ["toast / deep modal", "2000"]];
const FOUNDATION_TOKENS: ComponentEntry[] = [
  {
    id: "spacing", name: "Spacing & rhythm", category: "spacing", status: "approved",
    summary: "The 4pt spacing scale from design/tokens.ts.",
    sources: [{ path: "design/tokens.ts", note: "space" }],
    render: () => <Stage width={520}><div style={{ display: "flex", flexDirection: "column", gap: 10 }}>{SPACE.map((s) => <div key={s} style={{ display: "flex", alignItems: "center", gap: 14 }}><span style={{ height: 14, width: s, background: CORAL, borderRadius: 3, flex: "none" }} /><code style={{ fontSize: 11, color: T_MUTED, fontFamily: MONO }}>{s}px</code></div>)}</div></Stage>,
  },
  {
    id: "radii", name: "Border radii", category: "radii", status: "approved",
    summary: "The radius scale from design/tokens.ts.",
    sources: [{ path: "design/tokens.ts", note: "radius" }],
    render: () => <Stage width={520}><div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>{RADII.map(([n, r]) => <div key={n} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}><span style={{ width: 54, height: 54, background: "#fff", border: "1.5px solid rgba(45,24,16,0.18)", borderRadius: r }} /><code style={{ fontSize: 11, color: T_MUTED, fontFamily: MONO }}>{n} · {r === 999 ? "pill" : r + "px"}</code></div>)}</div></Stage>,
  },
  {
    id: "elevation", name: "Shadows & elevation", category: "elevation", status: "approved",
    summary: "The glass elevation shadows from design/tokens.ts.",
    sources: [{ path: "design/tokens.ts", note: "shadow" }],
    render: () => <Stage width={560}><div style={{ display: "flex", gap: 26, flexWrap: "wrap" }}>{([["glass", "0 4px 20px rgba(255,138,101,0.06), 0 1px 4px rgba(45,24,16,0.04)"], ["lifted", "0 8px 32px rgba(255,138,101,0.10), 0 2px 8px rgba(45,24,16,0.06)"]] as [string, string][]).map(([n, sh]) => <div key={n} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}><span style={{ width: 92, height: 56, background: "#fff", borderRadius: 12, boxShadow: sh }} /><code style={{ fontSize: 11, color: T_MUTED, fontFamily: MONO }}>{n}</code></div>)}</div></Stage>,
  },
  {
    id: "sizing", name: "Control sizing", category: "sizing", status: "approved",
    summary: "Control heights — sm 32 / base 40 / lg 48 (buttons, inputs, selects).",
    sources: [{ path: "app/agent/styles/agent-system.css", note: "agent-btn / agent-input sizes" }],
    render: () => <Stage><div style={{ display: "flex", flexDirection: "column", gap: 10 }}>{SIZES.map(([n, h]) => <div key={n} style={{ display: "flex", alignItems: "center", gap: 12 }}><span style={{ height: h, minWidth: 120, display: "grid", placeItems: "center", background: "#fff", border: "1px solid rgba(45,24,16,0.14)", borderRadius: 8, fontSize: 13, color: T_INK }}>Control</span><code style={{ fontSize: 11, color: T_MUTED, fontFamily: MONO }}>{n} · {h}px</code></div>)}</div></Stage>,
  },
  {
    id: "z-index", name: "Layering & z-index", category: "layering", status: "approved",
    summary: "The z-index rungs from design/tokens.ts.",
    sources: [{ path: "design/tokens.ts", note: "zIndex" }],
    render: () => <Stage><div style={{ display: "flex", flexDirection: "column", gap: 8 }}>{ZLAYERS.map(([n, z]) => <div key={n} style={{ display: "flex", justifyContent: "space-between", gap: 16 }}><span style={{ fontSize: 13, color: T_INK }}>{n}</span><code style={{ fontSize: 11, color: T_MUTED, fontFamily: MONO }}>{z}</code></div>)}</div></Stage>,
  },
];

/* Third batch — captured from the WELCOME MODAL (first-run onboarding). The first
   canonical modal; it reuses the X + primary/ghost buttons already catalogued. */
const MODAL_ENTRIES: ComponentEntry[] = [
  {
    id: "modal-welcome",
    name: "Modal / dialog",
    category: "modals",
    status: "implemented",
    keywords: ["modal", "dialog", "welcome", "onboarding", "first run", "overlay", "backdrop", "drawer", "popup"],
    summary: "The first canonical modal — a centred card over a dimmed backdrop, with step dots, a title + lede (no eyebrow), divided feature rows fronted by flat-coral icon circles, and a footer pairing the ghost + primary buttons at equal height. A 3-step wizard (intro → chase preferences → ready). Becomes a bottom drawer below 1200px.",
    variants: [{ id: "modal", label: "Modal (≥ 1200px)" }, { id: "drawer", label: "Bottom drawer (< 1200px)" }, { id: "steps", label: "3-step wizard" }],
    states: [{ id: "in", label: "Opening" }, { id: "out", label: "Closing" }, { id: "step", label: "Step cross-fade" }],
    sources: [
      { path: "components/agent/SelfManagedWelcomeModal.tsx", note: "self-managed welcome" },
      { path: "components/agent/ProgressorWelcomeModal.tsx", note: "progressor welcome (shares the styles)" },
      { path: "components/agent/welcome-steps-styles.ts", note: "the shared styles" },
    ],
    exceptions: [
      { title: "Buttons match the standard ones exactly", detail: "This modal sits in a part of the page where our normal button would clash with its surroundings, so instead of dropping the real button in, we copy its look exactly: solid coral, the same text size, and a quiet and a solid button of the same height sitting together. See the Primary and ghost buttons entry.", source: "components/agent/welcome-steps-styles.ts", scope: "shared" },
      { title: "Opening, closing and drawer motion", detail: "The modal eases in and zooms out when it closes. On narrower screens it slides up from the bottom like a drawer and slides down to close, and the steps fade between each other. All of this stops for anyone who prefers reduced motion.", scope: "shared" },
      { title: "Coral icon circles and the standard close", detail: "The 42px icon circles that front each feature are solid coral (they used to be a gradient), see the Icon circle entry, and the close uses our standard X. It's the same coral as the buttons and the option picker.", scope: "shared" },
    ],
    render: ({ theme }) => <WelcomeModalStep1 theme={theme} />,
  },
  {
    id: "icon-circle",
    name: "Icon circle (badge)",
    category: "badges",
    status: "implemented",
    keywords: ["icon circle", "badge", "chip", "feature", "coral circle", "orange circle", "avatar"],
    summary: "The 42px flat-coral circle that fronts a feature row — a white Phosphor glyph on flat coral with a soft coral shadow. One coral, matching the buttons and radio.",
    sources: [{ path: "components/agent/welcome-steps-styles.ts", note: ".pw-badges .pw-chip" }],
    render: () => (
      <Stage>
        <div style={{ display: "flex", gap: 14 }}>
          {[House, BellRinging, WarningCircle, Eye].map((Ic, i) => (
            <span key={i} style={{ width: 42, height: 42, borderRadius: "50%", background: CORAL, color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", boxShadow: "0 5px 14px rgba(255,107,74,0.30)" }}><Ic size={20} weight="regular" /></span>
          ))}
        </div>
      </Stage>
    ),
  },
  {
    id: "step-dots",
    name: "Step dots",
    category: "progress",
    status: "implemented",
    keywords: ["dots", "progress", "steps", "wizard", "pagination", "modal", "carousel"],
    summary: "The modal's progress indicator — small dots, the active one widening to a coral pill on a 220ms ease. Distinct from the two-bar Step progress used on sign-up.",
    sources: [{ path: "components/agent/welcome-steps-styles.ts", note: ".pw-dots / .pw-dot" }],
    render: () => <Stage><StepDotsDemo /></Stage>,
  },
  {
    id: "back-link",
    name: "Back link",
    category: "buttons",
    status: "implemented",
    keywords: ["back", "arrow", "text button", "tertiary", "navigation", "return", "back to"],
    summary: "The quiet back control — a muted text button with a leading arrow (“← Back”, “Back to chases”). Not a filled button: it reads as a low-emphasis text link and warms to a slightly stronger ink on hover.",
    sources: [{ path: "components/agent/welcome-steps-styles.ts", note: ".pw-back (modal footer / link row)" }],
    exceptions: [{ title: "Quiet grey, not coral", detail: "Unlike the coral links, the back link is deliberately low-key: soft grey text with a leading arrow that darkens a little on hover. It's a gentle way back, not a main action.", source: "components/agent/welcome-steps-styles.ts", scope: "shared" }],
    render: () => renderBackLink(BACK_LINKS),
    variants: [
      { id: "all", label: "Every back label", render: () => renderBackLink(BACK_LINKS) },
      ...BACK_LINKS.map((l) => ({ id: l.toLowerCase().replace(/\s+/g, "-"), label: l, render: () => renderBackLink([l]) })),
    ],
  },
  {
    id: "preference-row",
    name: "Preference row",
    category: "rows",
    status: "implemented",
    keywords: ["row", "toggle row", "setting", "preference", "list item", "switch row", "chase"],
    summary: "A label + description paired with a LiquidToggle, stacked in a bordered group — the modal's chase preferences. The toggle is the canonical Toggle / Switch; this is the row that frames it.",
    sources: [{ path: "components/agent/welcome-steps-styles.ts", note: ".pw-trow / .pw-tr-t / .pw-tr-d" }],
    exceptions: [{ title: "Uses the standard on/off toggle", detail: "The switch here is our standard toggle in coral (see the Toggle / Switch entry). This entry is about the row that frames it, not the switch itself.", scope: "shared" }],
    render: () => <Stage><PreferenceRowsDemo /></Stage>,
  },
];

/* Fourth batch — the EMPTY-STATE system (agent app). One hero + a row of info
   cards, shared across every empty page (Hub, Reminders, Chains, Comms, …). */
/* Info-card (SetupCard) variants — the REAL explainer-card copy from every empty
   state across the agent app, so the gallery lets you step through and proof each
   page's text. Add a set here when a new empty state ships. (Portals + Command
   Centre excluded, per the canonical-library scope.) */
type InfoCardSet = { id: string; label: string; cards: { Ic: typeof BellRinging; t: string; d: string; fg: string }[] };
const INFO_BLUE = "#2f74e0", INFO_GREEN = "#0f9d6b";
const INFO_CARD_SETS: InfoCardSet[] = [
  { id: "reminders", label: "Reminders", cards: [
    { Ic: BellRinging, t: "Chases surface automatically", d: "See what needs chasing and when, as each sale progresses.", fg: CORAL },
    { Ic: Eye, t: "Know who to follow up with", d: "Identify who’s responsible for the next update.", fg: INFO_BLUE },
    { Ic: WarningCircle, t: "Keep every sale moving", d: "See overdue and upcoming chases at a glance.", fg: INFO_GREEN },
  ] },
  { id: "auto-emails", label: "Auto emails", cards: [
    { Ic: Envelope, t: "Every milestone, covered", d: "Send branded updates as each sale progresses, keeping clients informed from instruction to completion.", fg: CORAL },
    { Ic: PaperPlaneTilt, t: "Chasing, without the hassle", d: "Automatically follow up on overdue updates, on your schedule and on your behalf.", fg: INFO_BLUE },
    { Ic: ChartBarIC, t: "Know who's up to date", d: "See what's been sent, opened and replied to, all in one place.", fg: INFO_GREEN },
  ] },
  { id: "chains", label: "Chains", cards: [
    { Ic: LinkSimpleIC, t: "Every link in view", d: "See the properties above and below your sale, and how each one is progressing.", fg: CORAL },
    { Ic: MagnifyingGlass, t: "Spot what's holding things up", d: "Find delays across the chain, so you know where to focus your attention.", fg: INFO_BLUE },
    { Ic: ChatCircleDotsIC, t: "Keep everyone in the loop", d: "Share progress with the people involved, so everyone knows where things stand.", fg: INFO_GREEN },
  ] },
  { id: "hub", label: "Hub", cards: [
    { Ic: FolderOpenIC, t: "Everything in one place", d: "Keep buyers, sellers, solicitors, milestones and documents together on each sale.", fg: CORAL },
    { Ic: ListChecksIC, t: "Know what needs attention", d: "See what's outstanding, what needs chasing and which sales are falling behind.", fg: INFO_BLUE },
    { Ic: UsersThree, t: "Keep everyone in the picture", d: "Give clients live progress updates, with solicitor replies and activity saved to the file.", fg: INFO_GREEN },
  ] },
  { id: "updates", label: "Updates", cards: [
    { Ic: Envelope, t: "Solicitor replies, without the chasing", d: "See replies to automatic chases, including any dates or updates provided by solicitors.", fg: CORAL },
    { Ic: ChartBarIC, t: "See every sale's progress", d: "View each sale's current stage, progress towards completion and what needs attention next.", fg: INFO_BLUE },
    { Ic: Eye, t: "See who confirmed each step", d: "Know when a buyer, seller or solicitor confirms a milestone, and who confirmed it.", fg: INFO_GREEN },
  ] },
  { id: "progression-owner", label: "Progression owner", cards: [
    { Ic: HandshakeIC, t: "Add the agents you work with", d: "Give each agent their own login and access to their sales, while you manage your entire client portfolio.", fg: CORAL },
    { Ic: ListChecksIC, t: "Create and progress their sales", d: "Manage every sale from offer accepted to completion, with milestones, chasing and documents in one place.", fg: INFO_BLUE },
    { Ic: UsersThree, t: "Keep everyone in the picture", d: "Buyers and sellers see you as their point of contact and can follow their sale's progress.", fg: INFO_GREEN },
  ] },
  { id: "analytics", label: "Analytics", cards: [
    { Ic: TimerIC, t: "See which solicitors move fastest", d: "Compare firms by how long their sales take to reach exchange.", fg: CORAL },
    { Ic: FunnelIC, t: "Measure your conversion", d: "Track how many agreed sales reach exchange and how long they take to get there.", fg: INFO_BLUE },
    { Ic: TrendUpIC, t: "Forecast your commission", d: "See expected fees alongside commission already secured at exchange.", fg: INFO_GREEN },
  ] },
];
function renderInfoCardRow(cards: InfoCardSet["cards"]) {
  return (
    <Stage width={580}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
        {cards.map((c) => (
          <div key={c.t} style={{ padding: "18px 18px 16px", borderRadius: 14, border: "1px solid rgba(45,24,16,0.08)", background: "#fff", height: "100%" }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
              <span style={{ color: c.fg, display: "flex", flexShrink: 0 }}><c.Ic size={20} weight="regular" /></span>
              <div style={{ minWidth: 0 }}>
                <p style={{ margin: "0 0 3px", fontSize: 14, fontWeight: 600, color: T_INK, lineHeight: 1.3 }}>{c.t}</p>
                <p style={{ margin: 0, fontSize: 12.5, color: T_MUTED, lineHeight: 1.5 }}>{c.d}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </Stage>
  );
}

/* Empty-state hero variants — the REAL heading + lede + primary CTA from every
   empty page across the agent app, so the gallery steps through and proofs each
   page's hero text. (Portals + Command Centre excluded.) */
const EMPTY_HERO_SETS: { id: string; label: string; heading: string; sub: string; cta: string | null }[] = [
  { id: "reminders", label: "Reminders", heading: "Your chases will appear here", sub: "As your clients' sales progress, we'll bring every chase and follow-up together so nothing gets overlooked.", cta: "Add a new sale" },
  { id: "auto-emails", label: "Auto emails", heading: "Client updates, taken care of", sub: "From milestones to reminders, we'll keep your clients updated automatically, so you can spend less time chasing and more time moving sales forward.", cta: "Add a new sale" },
  { id: "chains", label: "Chains", heading: "See the bigger picture", sub: "Follow the whole chain, not just your sale. See how every link is progressing and spot anything that could delay exchange.", cta: "Add a new sale" },
  { id: "hub", label: "Hub", heading: "Your pipeline starts with one sale", sub: "Add your first sale and we'll start tracking its progress, what's outstanding and what needs your attention.", cta: "Add your first sale" },
  { id: "updates", label: "Updates", heading: "Nothing to catch up on yet", sub: "Updates from across your sales will appear here as they happen.", cta: null },
  { id: "todo", label: "To-Do", heading: "Nothing on your list yet", sub: "Your tasks, reminders and requests will appear here.", cta: "Add a to-do" },
  { id: "progression-owner", label: "Progression owner", heading: "Your pipeline starts with your first client", sub: "Add an estate agent you work with, then create their first sale. We'll help you track progress, outstanding work and what needs your attention.", cta: "Add your first client" },
  { id: "analytics", label: "Analytics", heading: "See what's really happening in your agency", sub: "Add your sales and TSP will turn exchanges, delays and fees into insights you can act on.", cta: "Add your first sale" },
  { id: "all-files", label: "All files", heading: "Your pipeline starts here", sub: "Add your first sale and keep everything together, from offer accepted through to completion.", cta: "Add your first sale" },
  { id: "enquiries", label: "Enquiries", heading: "Enquiries will appear here", sub: "Once a sale reaches the enquiries stage, we'll show you anything that needs chasing or reviewing.", cta: null },
];
function renderEmptyHero(s: (typeof EMPTY_HERO_SETS)[number]) {
  const coral = { "--foreground": CORAL, "--background": "#ffffff" } as CSSProperties;
  return (
    <div className="arc-scope" style={{ display: "flex", justifyContent: "center", "--control-on": CORAL } as CSSProperties}>
      <div style={{ width: 480, maxWidth: "100%", position: "relative", overflow: "hidden", borderRadius: 16, minHeight: 170, padding: "28px 30px", border: "1px solid rgba(45,24,16,0.08)", background: "linear-gradient(100deg, rgba(255,107,74,0.14), rgba(255,107,74,0.05) 52%, transparent 78%)" }}>
        <p style={{ margin: "0 0 8px", fontSize: 28, fontWeight: 600, color: T_INK, letterSpacing: "-0.01em", lineHeight: 1.15 }}>{s.heading}</p>
        <p style={{ margin: s.cta ? "0 0 20px" : 0, fontSize: 13.5, color: T_MUTED, lineHeight: 1.6, maxWidth: 360 }}>{s.sub}</p>
        {s.cta ? (
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <Button type="button" variant="primary" size="md" style={coral}>{s.cta}</Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/* Banner / prompt-card variants — the real prompt cards beneath an empty state:
   Finish-setup, the dismissible email nudge (ghost + dismiss X + coral footnote
   link), and Explore-demo. Faithful copy + icon per card. */
type BannerSet = { id: string; label: string; Ic: typeof House; title: string; body: string; cta: string; dismissible?: boolean; footnote?: string; ghost?: string };
const BANNER_SETS: BannerSet[] = [
  { id: "finish-setup", label: "Finish setup", Ic: House, title: "Finish setting up your workspace", body: "Add your details, personalise your agency and invite your team.", cta: "Continue setup" },
  { id: "email-nudge", label: "Email nudge (dismissible)", Ic: PaperPlaneTilt, title: "Send emails from your own address", body: "Connect your agency email so client updates come directly from you, keeping every communication familiar, personal and on-brand.", cta: "Connect my email", ghost: "Not now", dismissible: true, footnote: "Personalise your client emails" },
  { id: "explore-demo", label: "Explore demo", Ic: Eye, title: "See what a sale looks like", body: "Explore an example property file with milestones, contacts and activity already in place.", cta: "Explore demo sale" },
];
function renderBanner(s: BannerSet) {
  const coral = { "--foreground": CORAL, "--background": "#ffffff" } as CSSProperties;
  const Ic = s.Ic;
  return (
    <div className="arc-scope" style={{ width: "100%", ...( { "--control-on": CORAL } as CSSProperties) }}>
      <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 10, padding: "16px 20px", borderRadius: 14, border: "1px solid rgba(45,24,16,0.08)", background: "#fff" }}>
        {s.dismissible ? (
          <button type="button" aria-label="Dismiss" style={{ position: "absolute", top: 12, right: 12, border: "none", background: "transparent", color: T_MUTED, cursor: "pointer", display: "flex", padding: 0 }}><X size={16} /></button>
        ) : null}
        <div style={{ display: "flex", alignItems: "center", gap: 16, justifyContent: "space-between", flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
            <span style={{ color: CORAL, display: "flex", flexShrink: 0 }}><Ic size={20} weight="regular" /></span>
            <div style={{ minWidth: 0 }}>
              <p style={{ margin: "0 0 2px", fontSize: 14, fontWeight: 600, color: T_INK }}>{s.title}</p>
              <p style={{ margin: 0, fontSize: 12.5, color: T_MUTED, lineHeight: 1.5 }}>{s.body}</p>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
            {s.ghost ? <Button type="button" variant="ghost" size="sm">{s.ghost}</Button> : null}
            <Button type="button" variant="primary" size="sm" style={coral}>{s.cta}</Button>
          </div>
        </div>
        {s.footnote ? (
          <p style={{ margin: 0, fontSize: 12, color: T_MUTED }}>Want to make these emails your own? <span style={{ color: CORAL, fontWeight: 600 }}>{s.footnote}</span></p>
        ) : null}
      </div>
    </div>
  );
}

const EMPTY_ENTRIES: ComponentEntry[] = [
  {
    id: "empty-hero",
    name: "Empty-state hero",
    category: "empty-error",
    status: "implemented",
    keywords: ["empty", "empty state", "hero", "onboarding", "zero state", "placeholder", "first run"],
    summary: "The coral-tint hero that fronts every empty page — a title + lede with a flat-coral primary and a white/outline secondary, and a light/dark illustration on the right. No pill above the title (removed as noise, 2026-11-20).",
    sources: [
      { path: "components/agent/HubEmptyState.tsx", note: "hub" },
      { path: "components/agent/RemindersEmptyState.tsx", note: "reminders" },
      { path: "app/agent/styles/agent-system.css", note: ".agent-empty button scope" },
    ],
    exceptions: [
      { title: "Standard buttons on empty screens", detail: "On these empty screens the app's glossy main button becomes the plain coral one and the secondary becomes the white outline one. This only applies here, so the rest of the app is unchanged. See the Buttons entry.", source: "app/agent/styles/agent-system.css", scope: "shared" },
      { title: "Artwork suits light and dark", detail: "There's an illustration on the right that fades softly into the card, with its own light and dark versions. Both themes are treated as equals on every empty screen.", scope: "shared" },
    ],
    render: () => {
      const coral = { "--foreground": CORAL, "--background": "#ffffff" } as CSSProperties;
      return (
        <div className="arc-scope" style={{ display: "flex", justifyContent: "center", "--control-on": CORAL } as CSSProperties}>
          <div style={{ width: 480, maxWidth: "100%", position: "relative", overflow: "hidden", borderRadius: 16, minHeight: 170, padding: "28px 30px", border: "1px solid rgba(45,24,16,0.08)", background: "linear-gradient(100deg, rgba(255,107,74,0.14), rgba(255,107,74,0.05) 52%, transparent 78%)" }}>
            <p style={{ margin: "0 0 8px", fontSize: 28, fontWeight: 600, color: T_INK, letterSpacing: "-0.01em", lineHeight: 1.15 }}>Your chases will appear here</p>
            <p style={{ margin: "0 0 20px", fontSize: 13.5, color: T_MUTED, lineHeight: 1.6, maxWidth: 360 }}>As your sales progress, we&rsquo;ll bring every chase and follow-up together so nothing gets overlooked.</p>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <Button type="button" variant="primary" size="md" style={coral}>Add a new sale</Button>
              <Button type="button" variant="secondary" size="md">Explore a demo</Button>
            </div>
          </div>
        </div>
      );
    },
    variants: EMPTY_HERO_SETS.map((s) => ({ id: s.id, label: s.label, render: () => renderEmptyHero(s) })),
  },
  {
    id: "banner-card",
    name: "Banner / prompt card",
    category: "cards",
    status: "implemented",
    keywords: ["banner", "prompt", "nudge", "callout", "cta card", "finish setup", "email nudge", "demo card"],
    summary: "The horizontal prompt card beneath an empty state — an icon, a title + line of copy, and a CTA on the right. The card's main action is the canonical flat-coral primary (the card sits in a .agent-canon-cta scope). Optional quiet ghost (“Not now”), a coral link, and a dismiss X. Used for Finish-setup, the email nudge, and Explore-demo.",
    sources: [
      { path: "components/agent/HubEmptyState.tsx", note: "Finish setup" },
      { path: "components/agent/EmailSetupPrompt.tsx", note: "Email nudge (dismissible)" },
      { path: "components/transactions/AllFilesEmptyState.tsx", note: "Explore demo" },
    ],
    exceptions: [{ title: "Standard buttons throughout", detail: "The main action is the standard coral button, the dismiss is the standard X, and a second line pairs a quiet 'Not now' with a coral link. This replaced some older one-off coral-tinted pill buttons.", scope: "shared" }],
    render: () => renderBanner(BANNER_SETS[0]),
    variants: BANNER_SETS.map((s) => ({ id: s.id, label: s.label, render: () => renderBanner(s) })),
  },
  {
    id: "info-card",
    name: "Info card (what-happens-next)",
    category: "cards",
    status: "implemented",
    keywords: ["info card", "feature card", "what happens next", "setup card", "empty state", "icon card"],
    summary: "The little explainer cards under an empty-state hero — a tinted icon on the LEFT with a title (14/600) and a line of copy beside it, left-aligned, in a glass card. Same in light + dark on every empty page. Tints: coral / blue / green.",
    sources: [{ path: "components/agent/SetupCard.tsx", note: "the card — icon-left, alignItems flex-start" }, { path: "components/agent/HubEmptyState.tsx", note: ".setup-cards-3 row" }],
    // Every empty state's real explainer-card copy — step through each via the
    // variant chips to proof all the texts in one place (critique: all variants).
    render: () => renderInfoCardRow(INFO_CARD_SETS[0].cards),
    variants: INFO_CARD_SETS.map((s) => ({ id: s.id, label: s.label, render: () => renderInfoCardRow(s.cards) })),
  },
];

/* Pipeline-stage tiles — the six real hub stages (Just in → Completed), each with
   its own accent, icon, status dot and count. The entry used to show only "Just
   in"; this steps through all six. */
const PIPE_STAGES: { key: string; label: string; sub: string; status: string; rgb: string; accent: string; Ic: typeof House; count: number; sample: string }[] = [
  { key: "justIn", label: "Just in", sub: "New & onboarding", status: "New", rgb: "16,185,129", accent: "#0d9488", Ic: FolderOpenIC, count: 59, sample: "Flat 3" },
  { key: "moving", label: "Moving", sub: "Searches & early legals", status: "Searches", rgb: "59,130,246", accent: "#2563eb", Ic: MagnifyingGlass, count: 24, sample: "12 Oak Road" },
  { key: "legal", label: "Legal work", sub: "Enquiries", status: "Enquiries", rgb: "99,102,241", accent: "#4f46e5", Ic: ChatCircleDotsIC, count: 18, sample: "4 Elm Avenue" },
  { key: "nearly", label: "Nearly there", sub: "Ready to exchange", status: "Ready", rgb: "245,158,11", accent: "#b45309", Ic: CheckSquareIC, count: 7, sample: "9 Birch Close" },
  { key: "exchanged", label: "Exchanged", sub: "Between exchange and completion", status: "Exchanged", rgb: "139,92,246", accent: "#7c3aed", Ic: ArrowsClockwise, count: 5, sample: "22 Rothamsted" },
  { key: "completed", label: "Completed", sub: "Done this month", status: "Completed", rgb: "16,185,129", accent: "#047857", Ic: KeyIC, count: 12, sample: "5 Maple Drive" },
];
function renderPipeStage(s: (typeof PIPE_STAGES)[number]) {
  const Ic = s.Ic;
  return (
    <Stage width={240}>
      <div style={{ borderRadius: 16, padding: "16px 16px 14px", border: "1px solid rgba(45,24,16,0.08)", background: `linear-gradient(160deg, rgba(${s.rgb},0.10), rgba(${s.rgb},0.03))`, height: 180, display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: "#20242E", letterSpacing: "-0.01em" }}>{s.label}</span>
          <Ic size={18} weight="regular" color={s.accent} />
        </div>
        <div style={{ fontSize: 30, fontWeight: 800, lineHeight: 1, letterSpacing: "-0.02em", color: "#20242E", marginTop: 8, fontVariantNumeric: "tabular-nums" }}>{s.count}</div>
        <span style={{ fontSize: 11, color: "#9a938a", marginTop: 4 }}>{s.sub}</span>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: "auto" }}>
          <span style={{ width: 30, height: 30, borderRadius: 8, flexShrink: 0, display: "grid", placeItems: "center", background: "#fff", color: "#9a938a" }}><House size={14} weight="fill" /></span>
          <span style={{ fontSize: 12, fontWeight: 600, color: "#20242E" }}>{s.sample} · <span style={{ color: s.accent }}>{s.status}</span></span>
        </div>
        <span style={{ fontSize: 11, color: "#9a938a", marginTop: 8 }}>+{s.count - 1} more</span>
      </div>
    </Stage>
  );
}

/* Hub page — the canonical primitives every element on /agent/hub renders through
   (catalogued 2026-11-21 so the whole page is findable in the gallery). */
const HUB_ENTRIES: ComponentEntry[] = [
  {
    id: "hub-card",
    name: "Hub attention card (shell + header)",
    category: "cards",
    status: "implemented",
    keywords: ["hub card", "attention card", "collapsible", "accordion", "glass", "shell", "file at risk"],
    summary: "The shared hub attention-card shell — a baked GlassCard + collapsible header (24px tinted icon · count-in-title · subtitle · rotating chevron) + the agent-acc drawer body. Extracted into components/hub/HubCard.tsx; six cards render through it.",
    sources: [{ path: "components/hub/HubCard.tsx", note: "the shell" }],
    render: () => (
      <Stage width={360}>
        <div style={{ borderRadius: 16, overflow: "hidden", border: "1px solid rgba(45,24,16,0.08)", background: "#fff" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 20px" }}>
            <WarningCircle size={24} color="#C73E3E" />
            <div style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 14, fontWeight: 650 }}><span style={{ color: "#C73E3E", fontWeight: 700 }}>1</span> file at risk</span>
              <span style={{ display: "block", fontSize: 11, color: "#9a938a", marginTop: 2 }}>Our overnight checks flagged sales that may have stalled.</span>
            </div>
            <CaretDown size={14} weight="bold" color="#9a938a" style={{ transform: "rotate(180deg)" }} />
          </div>
        </div>
      </Stage>
    ),
  },
  {
    id: "hub-row",
    name: "Hub property row (scaffold)",
    category: "rows",
    status: "implemented",
    keywords: ["hub row", "property row", "accent bar", "thumb", "address", "tail", "flush row"],
    summary: "The shared property-row scaffold — agent-hover-row wrapper, 3px left accent bar, flush separator, flex body, responsive hub-r-tail. components/hub/HubRow.tsx; four cards flow through it; content stays per-card slots.",
    sources: [{ path: "components/hub/HubRow.tsx", note: "the scaffold" }],
    render: () => (
      <Stage width={360}>
        <div style={{ borderRadius: 16, overflow: "hidden", border: "1px solid rgba(45,24,16,0.08)", background: "#fff" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 20px 12px 17px", borderLeft: "3px solid #E0942E" }}>
            <span style={{ width: 44, height: 44, borderRadius: 10, flexShrink: 0, display: "grid", placeItems: "center", background: "rgba(45,24,16,0.05)", color: "#9a938a" }}><House size={18} weight="fill" /></span>
            <div style={{ minWidth: 0, flex: "1 1 220px" }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>8 Chandler Court, Altrincham</span>
              <span style={{ display: "block", fontSize: 11, fontWeight: 700, color: "#E0942E", marginTop: 2 }}>Awaiting solicitor reply</span>
            </div>
            <button className={buttonClasses({ variant: "outline", size: "sm" })} style={{ gap: 5 }}><PaperPlaneTilt size={13} weight="bold" /> Chase</button>
          </div>
        </div>
      </Stage>
    ),
  },
  {
    id: "hub-split-button",
    name: "Hub split-button (label + caret menu)",
    category: "buttons",
    status: "implemented",
    keywords: ["split button", "chase", "take off hold", "done", "caret", "dropdown", "row action menu"],
    summary: "A label action joined to a caret that opens the canonical RowActionMenu. components/hub/HubSplitButton.tsx; the menu is the existing RowActionMenu, unchanged.",
    sources: [{ path: "components/hub/HubSplitButton.tsx" }, { path: "components/hub/RowActionMenu.tsx", note: "the menu (unchanged)" }],
    render: () => renderSplitBtn(SPLIT_ACTIONS[0]),
    variants: SPLIT_ACTIONS.map((a) => ({ id: a.toLowerCase().replace(/\s+/g, "-"), label: a, render: () => renderSplitBtn(a) })),
  },
  {
    id: "icon-button",
    name: "Icon button / circle close (✕)",
    category: "buttons",
    status: "implemented",
    keywords: ["icon button", "close", "dismiss", "x", "circle", "modal close", "top right"],
    summary: "The canonical circular icon button — the close/dismiss ✕ for modals (top-right) and row dismiss. Neutral, fades to a soft circular shade on hover. .agent-icon-btn (sm 22px / md 28px). The one X across the app.",
    sources: [{ path: "app/agent/styles/agent-system.css", note: ".agent-icon-btn" }, { path: "components/account/chrome/RowActionsMenu.tsx", note: "a consumer" }, { path: "components/agent/ProgressorWelcomeModal.tsx", note: "modal close (migrated here from its own 30px X)" }],
    exceptions: [{ title: "Bigger tap target than it looks", detail: "The icon stays small, but the clickable circle around it is larger (at least 40px), so it's easy to hit without making the icon bulky. The soft circle only appears on hover, so at rest it's just the icon.", source: "app/agent/styles/agent-system.css", scope: "shared" }],
    render: () => renderIconBtn(ICON_BTN_SET[0], "md"),
    variants: [
      { id: "sizes", label: "Sizes (sm 22 / md 28)", render: () => renderIconBtn(ICON_BTN_SET[0], "both") },
      ...ICON_BTN_SET.map((s) => ({ id: s.id, label: s.label, render: () => renderIconBtn(s, "md") })),
    ],
  },
  {
    id: "info-tip-button",
    name: "Info tip button ⓘ",
    category: "buttons",
    status: "implemented",
    keywords: ["info", "tip", "help", "i button", "circled i", "popover", "hint", "explainer", "cheatsheet"],
    summary: "The quiet circled-i affordance that reveals a short tip popover. Muted at rest, warming to a faint coral (your primary accent, drawn from the App Colour token so it follows a custom brand colour) on hover. Opens the canonical AnchoredPanel popover. The real component is mounted below (click the i) and is the same InfoTip the dictation mic now uses for its spoken-punctuation cheatsheet.",
    sources: [{ path: "components/ui/InfoTip.tsx", note: "the canonical component (mounted below)" }, { path: "components/dictation/DictationMic.tsx", note: "first consumer — the dictation tips" }, { path: "components/ui/Popover.tsx", note: "AnchoredPanel (the popover it opens)" }],
    exceptions: [{ title: "Warms to the accent on hover", detail: "At rest the i is a quiet muted grey. On hover it lifts to a faint coral, your primary accent, taken from the App Colour token so it follows a custom brand colour rather than a fixed one.", scope: "shared" }],
    render: () => (
      <Stage width={340}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, color: T_MUTED, fontSize: 12.5 }}>
          <InfoTip label="Info">
            <div style={{ fontSize: 12, fontWeight: 700, color: "rgb(var(--ui-ink,45,24,16))", marginBottom: 5 }}>A short, helpful tip</div>
            <p style={{ margin: 0, fontSize: 11.5, color: "rgba(var(--ui-ink,45,24,16),.65)", lineHeight: 1.4 }}>The i opens a small popover like this, explaining a control without cluttering the screen.</p>
          </InfoTip>
          <span>Hover for the accent tint, click to open the tip.</span>
        </div>
      </Stage>
    ),
  },
  {
    id: "sparkline",
    name: "Sparkline (mini trend chart)",
    category: "progress",
    status: "implemented",
    keywords: ["sparkline", "chart", "trend", "line", "exchange", "mini chart", "dataviz"],
    summary: "The canonical sparkline — resolution-accurate mini line chart (measured px, non-scaling stroke), coral line + emphasised endpoint, optional hover/touch scrub tooltip. components/ui/Sparkline.tsx (extracted from the hub's ExchangeSparkline). Pass values + an optional tooltip.",
    sources: [{ path: "components/ui/Sparkline.tsx", note: "the canonical" }, { path: "components/hub/ExchangeSparkline.tsx", note: "hub wrapper" }],
    render: () => (
      <Stage width={240}>
        <svg width={200} height={44} viewBox="0 0 200 44" style={{ display: "block", width: "100%" }} aria-hidden>
          <polyline points="5,36 32,30 60,33 88,20 116,25 144,12 172,16 195,5" fill="none" stroke={CORAL} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          <circle cx={195} cy={5} r={3} fill={CORAL} />
        </svg>
      </Stage>
    ),
  },
  {
    id: "hub-motion",
    name: "Hub motion (reveal · accordion · auto-animate)",
    category: "motion",
    status: "implemented",
    keywords: ["animation", "motion", "reveal", "accordion", "auto-animate", "loading dots", "section reveal"],
    summary: "The hub's motion vocabulary, catalogued: SectionReveal / AnimatedSection (staggered fade-up on load), the HubCard accordion (agent-acc grid-rows open/close + chevron rotate), auto-animate row removal (@formkit/auto-animate), and LoadingDots. Shared helpers, not per-card bespoke.",
    sources: [
      { path: "components/hub/SectionReveal.tsx", note: "staggered reveal" },
      { path: "components/hub/AnimatedSection.tsx", note: "fade-up on load" },
      { path: "components/hub/HubCard.tsx", note: "accordion drawer" },
      { path: "components/hub/LoadingDots.module.css", note: "loading dots" },
    ],
    render: () => (
      <Stage>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 12.5, color: "#5b5349" }}>
          <span>• SectionReveal / AnimatedSection — staggered fade-up on load</span>
          <span>• HubCard accordion — grid-rows open/close + chevron rotate</span>
          <span>• auto-animate — row removal on dismiss</span>
          <span>• LoadingDots — inline busy indicator</span>
        </div>
      </Stage>
    ),
  },
  {
    id: "pipe-stage-card",
    name: "Pipeline stage card",
    category: "cards",
    status: "implemented",
    keywords: ["pipeline", "stage", "just in", "moving", "legal work", "pipe-card", "count", "glance"],
    summary: "The 6 pipeline-stage tiles on the hub (Just in / Moving / Legal work / …). Label + big count (.pipe-count 30px) + sub-line + a sample property row + '+N more', tinted per stage accent. Styled by the .pipe-* classes; furthest-reached stages render as ReachedCard, the next as UpNextCard, later ones ghosted.",
    sources: [{ path: "components/hub/PipelineAtAGlance.tsx", note: "ReachedCard / UpNextCard / GhostCard" }, { path: "app/agent/styles/agent-system.css", note: ".pipe-card / .pipe-count" }],
    render: () => renderPipeStage(PIPE_STAGES[0]),
    variants: PIPE_STAGES.map((s) => ({ id: s.key, label: s.label, render: () => renderPipeStage(s) })),
  },
  {
    id: "chart-tooltip",
    name: "Chart / map tooltip (portalled)",
    category: "tooltips",
    status: "implemented",
    keywords: ["tooltip", "chart", "sparkline", "heat band", "hover", "portal", "frosted glass", "popup"],
    summary: "The frosted-glass hover tooltip for charts + the chain map — components/agent/ChartTipPortal.tsx. Portals to document.body so its backdrop-filter escapes the GlassCard backdrop root (which otherwise flattens it see-through). Used by Sparkline, HeatBand, the forecast + chain map. Pass x/y + content.",
    sources: [{ path: "components/agent/ChartTipPortal.tsx", note: "the canonical" }],
    render: () => (
      <Stage>
        <div style={{ display: "inline-block", background: "rgba(255,255,255,0.86)", backdropFilter: "blur(10px)", border: "0.5px solid rgba(45,24,16,0.12)", borderRadius: 10, boxShadow: "0 8px 24px rgba(0,0,0,0.12)", padding: "8px 12px", maxWidth: 250 }}>
          <p style={{ margin: 0, fontSize: 12, fontWeight: 700, color: "#20242E" }}>3 exchanges +2 weeks</p>
          <p style={{ margin: "4px 0 0", fontSize: 11.5, color: "rgba(32,36,46,0.6)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>22 Rothamsted Avenue, Harpenden</p>
          <p style={{ margin: "4px 0 0", fontSize: 11.5, color: "rgba(32,36,46,0.6)" }}>22 Rothamsted Avenue, Harpenden</p>
        </div>
      </Stage>
    ),
  },
  {
    id: "activity-row",
    name: "Recent-activity row",
    category: "rows",
    status: "implemented",
    keywords: ["activity", "recent", "feed", "milestone", "row", "agent-hover-row", "time ago"],
    summary: "The Recent-activity feed row — a tappable agent-hover-row: a tinted status glyph (no faded backer), a 13/600 title, an 11px muted context line, and a right-aligned 'N days ago'. Built on the shared agent-hover-row; the whole row links to the file's Activity tab. Pattern (inline on hub-view), registered here; the hover is the canonical agent-hover-row.",
    sources: [{ path: "app/agent/hub/hub-view.tsx", note: "Recent activity feed (inline, on agent-hover-row)" }],
    render: () => (
      <Stage width={420}>
        <div className="agent-hover-row" style={{ display: "flex", alignItems: "center", gap: 11, padding: "9px 8px", borderRadius: 10 }}>
          <span style={{ width: 22, flexShrink: 0, display: "grid", placeItems: "center", color: "var(--agent-success, #16a34a)" }}><WarningCircle size={19} weight="fill" /></span>
          <div style={{ minWidth: 0, flex: 1 }}>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Buyer&apos;s solicitor has received the draft contract pack</p>
            <p style={{ margin: "1px 0 0", fontSize: 11, color: "var(--agent-text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>9 Priory Gardens, Marlowe, ML3 6RD</p>
          </div>
          <span style={{ fontSize: 11, color: "var(--agent-text-muted)", whiteSpace: "nowrap", flexShrink: 0 }}>14 days ago</span>
        </div>
      </Stage>
    ),
  },

  /* ---- Stat + dataviz atoms (the canonicals the hub insight cards compose from) ---- */
  {
    id: "stat-number",
    name: "Stat numeral",
    category: "cards",
    status: "implemented",
    keywords: ["stat", "number", "numeral", "count", "figure", "tabular", "headline", "dataviz"],
    summary: "The canonical headline figure — one scale (30px md / 24px sm · 750 weight · tight tracking · tabular-nums), colour overridable for celebratory stats. Replaces the per-card inline 28/800 · 32/700 · 34/800 numerals so every hub number reads as one family. Live render of components/ui/StatNumber.tsx.",
    sources: [{ path: "components/ui/StatNumber.tsx" }],
    render: () => (
      <Stage>
        <div style={{ display: "flex", gap: 36, alignItems: "flex-end" }}>
          <div><span style={LBL}>md · 30px</span><StatNumber>128</StatNumber></div>
          <div><span style={LBL}>sm · 24px</span><StatNumber size="sm">7</StatNumber></div>
          <div><span style={LBL}>accent</span><StatNumber color={CORAL}>&pound;1.2m</StatNumber></div>
        </div>
      </Stage>
    ),
  },
  {
    id: "stat-block",
    name: "Stat header block",
    category: "cards",
    status: "implemented",
    keywords: ["stat", "header", "eyebrow", "value", "sub", "block", "card header", "pipeline at a glance"],
    summary: "The canonical stat-header group — eyebrow + StatNumber + optional sub-line, self-contained on tokens (not the shared agent-eyebrow class, so it stays decoupled). The header of Pipeline-at-a-glance and the insight cards. Live render of components/ui/StatBlock.tsx.",
    sources: [{ path: "components/ui/StatBlock.tsx" }],
    render: () => (
      <Stage width={260}>
        <StatBlock eyebrow="Pipeline at a glance" value="100 active sales" sub="Across 3 clients · updated just now" />
      </Stage>
    ),
  },
  {
    id: "mini-table",
    name: "Mini data-table",
    category: "tables",
    status: "implemented",
    keywords: ["table", "mini table", "breakdown", "clients", "key value", "compact table", "rows"],
    summary: "The canonical compact key/value table — uppercase 10px column headers, 13px tabular rows, hairline row separators. One flex label column (grows, ellipsis, bold ink) + any number of fixed-width right-aligned columns; each cell is a node so it can carry its own accent (a coral fee, a glide-link). Extracted from the hub's clients breakdown. Live render of components/ui/MiniTable.tsx.",
    sources: [{ path: "components/ui/MiniTable.tsx" }],
    render: () => (
      <Stage width={340}>
        <MiniTable
          columns={[
            { key: "client", header: "Client", flex: true },
            { key: "active", header: "Active", width: 54 },
            { key: "fee", header: "Your fee", width: 64 },
          ]}
          rows={[
            { key: "a", client: "Hunters, Altrincham", active: 18, fee: <span style={{ fontWeight: 600, color: "var(--agent-coral-deep)" }}>&pound;22k</span> },
            { key: "b", client: "Bridgfords, Sale", active: 11, fee: <span style={{ fontWeight: 600, color: "var(--agent-coral-deep)" }}>&pound;14k</span> },
            { key: "c", client: "Reeds Rains, Hale", active: 6, fee: <span style={{ fontWeight: 600, color: "var(--agent-coral-deep)" }}>&pound;7k</span> },
          ]}
        />
      </Stage>
    ),
  },
  {
    id: "donut",
    name: "Donut chart",
    category: "progress",
    status: "implemented",
    keywords: ["donut", "ring", "pie", "service split", "proportion", "dataviz", "chart"],
    summary: "The canonical donut — a proportion ring (recharts PieChart) with a hollow centre, empty-state fallback to a faint full ring when there is no data. The hub's Service-split chart (self-managed vs outsourced). Live render of components/ui/Donut.tsx.",
    sources: [{ path: "components/ui/Donut.tsx" }, { path: "components/hub/HubCharts.tsx", note: "ServiceSplitDonut wrapper" }],
    render: () => (
      <Stage>
        <div style={{ display: "inline-flex", gap: 20, alignItems: "center" }}>
          <Donut segments={[{ value: 64, color: CORAL }, { value: 36, color: "#E0942E" }]} />
          <div style={{ fontSize: 12.5, color: "var(--agent-text-secondary)", lineHeight: 1.8 }}>
            <div><span style={{ display: "inline-block", width: 9, height: 9, borderRadius: 2, background: CORAL, marginRight: 7 }} />Self-managed · 64%</div>
            <div><span style={{ display: "inline-block", width: 9, height: 9, borderRadius: 2, background: "#E0942E", marginRight: 7 }} />Outsourced · 36%</div>
          </div>
        </div>
      </Stage>
    ),
  },
  {
    id: "progress-ring",
    name: "Progress ring",
    category: "progress",
    status: "implemented",
    keywords: ["progress", "ring", "percent", "momentum", "gauge", "dataviz"],
    summary: "The canonical progress ring — a single-value percentage gauge with a centre label, animated sweep. The hub's momentum ring. Live render of components/ui/ProgressRing.tsx.",
    sources: [{ path: "components/ui/ProgressRing.tsx" }, { path: "components/hub/HubCharts.tsx", note: "MomentumRing wrapper" }],
    render: () => (
      <Stage>
        <div style={{ display: "inline-flex", gap: 24 }}>
          <ProgressRing value={68} />
          <ProgressRing value={34} label="34%" />
        </div>
      </Stage>
    ),
  },
  {
    id: "heat-band",
    name: "Heat band (weekly forecast)",
    category: "progress",
    status: "implemented",
    keywords: ["heat band", "forecast", "weekly", "exchange", "bars", "intensity", "dataviz", "chart"],
    summary: "The canonical heat band — a row of equal cells whose fill intensity encodes a per-bucket value, the strongest week emphasised, each cell an optional portalled tooltip. The hub's Exchange-forecast (expected exchanges per week). Live render of components/ui/HeatBand.tsx.",
    sources: [{ path: "components/ui/HeatBand.tsx" }, { path: "components/hub/HubCharts.tsx", note: "ForecastHeatBand wrapper" }],
    render: () => (
      <Stage width={340}>
        <HeatBand
          cells={[
            { label: "This wk", value: 2 },
            { label: "+1", value: 5, strong: true },
            { label: "+2", value: 3 },
            { label: "+3", value: 1 },
            { label: "+4", value: 0 },
            { label: "+5", value: 2 },
          ]}
        />
      </Stage>
    ),
  },

  /* ---- The six hub insight cards (compositions of the atoms above, through the HubCard shell) ---- */
  {
    id: "hub-pipeline-health",
    name: "Insight card · Pipeline health",
    category: "cards",
    status: "implemented",
    keywords: ["pipeline health", "insight card", "stat cells", "quiet", "awaiting reply", "at risk", "hub"],
    summary: "The Pipeline-health insight card — HubCard shell wrapping a grid of secondary stat cells (StatNumber size=\"sm\", tinted per state: quiet / awaiting reply / at risk). A composition, not bespoke: the shell, the numerals and the rows are all canonicals. Inline in app/agent/hub/hub-view.tsx (PipelineHealthCard).",
    sources: [{ path: "app/agent/hub/hub-view.tsx", note: "PipelineHealthCard" }, { path: "components/hub/HubCard.tsx", note: "shell" }, { path: "components/ui/StatNumber.tsx", note: "stat cells" }],
    render: () => (
      <Stage width={340}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14 }}>
          {[{ n: 12, c: "var(--agent-text-primary)", l: "Quiet 7+ days" }, { n: 5, c: "#E0942E", l: "Awaiting reply" }, { n: 2, c: "#C73E3E", l: "At risk" }].map((s) => (
            <div key={s.l}>
              <StatNumber size="sm" color={s.c}>{s.n}</StatNumber>
              <span style={{ ...LBL, textTransform: "none", letterSpacing: 0, marginTop: 4, fontWeight: 500 }}>{s.l}</span>
            </div>
          ))}
        </div>
      </Stage>
    ),
  },
  {
    id: "hub-exchange-forecast",
    name: "Insight card · Exchange forecast",
    category: "cards",
    status: "implemented",
    keywords: ["exchange forecast", "insight card", "heat band", "sparkline", "weekly", "hub"],
    summary: "The Exchange-forecast insight card — HubCard shell + StatBlock header + the HeatBand (expected exchanges per week). A composition of canonicals. Inline in app/agent/hub/hub-view.tsx (ExchangeForecastCard); the band is ForecastHeatBand → the canonical HeatBand.",
    sources: [{ path: "app/agent/hub/hub-view.tsx", note: "ExchangeForecastCard" }, { path: "components/ui/HeatBand.tsx" }, { path: "components/hub/HubCharts.tsx", note: "ForecastHeatBand" }],
    render: () => (
      <Stage width={340}>
        <StatBlock eyebrow="Exchange forecast" value="13 in 6 weeks" sub="Expected exchanges by week" />
        <div style={{ marginTop: 12 }}>
          <HeatBand cells={[{ label: "This wk", value: 2 }, { label: "+1", value: 5, strong: true }, { label: "+2", value: 3 }, { label: "+3", value: 1 }, { label: "+4", value: 0 }, { label: "+5", value: 2 }]} />
        </div>
      </Stage>
    ),
  },
  {
    id: "hub-service-split",
    name: "Insight card · Service split",
    category: "cards",
    status: "implemented",
    keywords: ["service split", "insight card", "donut", "self-managed", "outsourced", "hub"],
    summary: "The Service-split insight card — HubCard shell + the Donut (self-managed vs outsourced) + a legend. A composition of canonicals. Inline in app/agent/hub/hub-view.tsx (ServiceSplitCard); the ring is ServiceSplitDonut → the canonical Donut.",
    sources: [{ path: "app/agent/hub/hub-view.tsx", note: "ServiceSplitCard" }, { path: "components/ui/Donut.tsx" }, { path: "components/hub/HubCharts.tsx", note: "ServiceSplitDonut" }],
    render: () => (
      <Stage width={340}>
        <div style={{ display: "inline-flex", gap: 20, alignItems: "center" }}>
          <Donut segments={[{ value: 64, color: CORAL }, { value: 36, color: "#E0942E" }]} />
          <div style={{ fontSize: 12.5, color: "var(--agent-text-secondary)", lineHeight: 1.9 }}>
            <div><span style={{ display: "inline-block", width: 9, height: 9, borderRadius: 2, background: CORAL, marginRight: 7 }} />Self-managed · 64 sales</div>
            <div><span style={{ display: "inline-block", width: 9, height: 9, borderRadius: 2, background: "#E0942E", marginRight: 7 }} />Outsourced · 36 sales</div>
          </div>
        </div>
      </Stage>
    ),
  },
  {
    id: "hub-clients",
    name: "Insight card · Your clients",
    category: "cards",
    status: "implemented",
    keywords: ["clients", "breakdown", "insight card", "mini table", "fee", "hub"],
    summary: "The Your-clients insight card — HubCard shell + the MiniTable (per-client active / pipeline / your fee, with a coral fee or a 'Set fee' glide-link). A composition of canonicals. Inline in app/agent/hub/hub-view.tsx (ClientsBreakdownCard).",
    sources: [{ path: "app/agent/hub/hub-view.tsx", note: "ClientsBreakdownCard" }, { path: "components/ui/MiniTable.tsx" }],
    render: () => (
      <Stage width={340}>
        <MiniTable
          columns={[{ key: "client", header: "Client", flex: true }, { key: "active", header: "Active", width: 54 }, { key: "fee", header: "Your fee", width: 64 }]}
          rows={[
            { key: "a", client: "Hunters, Altrincham", active: 18, fee: <span style={{ fontWeight: 600, color: "var(--agent-coral-deep)" }}>&pound;22k</span> },
            { key: "b", client: "Bridgfords, Sale", active: 11, fee: <a className="agent-link" style={{ fontSize: 12, fontWeight: 600 }}>Set fee <ArrowRight size={11} weight="bold" className="agent-arrow-i" /></a> },
          ]}
        />
      </Stage>
    ),
  },
  {
    id: "hub-wins",
    name: "Insight card · Recent wins",
    category: "cards",
    status: "implemented",
    keywords: ["wins", "recent wins", "insight card", "stat", "exchanged", "completed", "celebrate", "hub"],
    summary: "The Recent-wins insight card — HubCard shell + StatNumber figures (exchanges / completions this month) with celebratory accent colours and a glyph per win. A composition of canonicals. components/hub/WinsCard.tsx.",
    sources: [{ path: "components/hub/WinsCard.tsx" }, { path: "components/ui/StatNumber.tsx" }],
    render: () => (
      <Stage width={340}>
        <div style={{ display: "flex", gap: 36 }}>
          <div><span style={LBL}>Exchanged · Nov</span><StatNumber color="#16a34a">9</StatNumber></div>
          <div><span style={LBL}>Completed · Nov</span><StatNumber color={CORAL}>6</StatNumber></div>
        </div>
      </Stage>
    ),
  },
  {
    id: "hub-diary",
    name: "Insight card · Upcoming diary",
    category: "cards",
    status: "implemented",
    keywords: ["diary", "upcoming", "insight card", "event row", "completion", "exchange date", "snooze", "hub"],
    summary: "The Upcoming-diary insight card — HubCard shell + DiaryEventRow rows (date-anchored events: exchange / completion, each confirmable or snoozable through a portalled menu). A composition built on the shared row + RowActionMenu. components/hub/DiaryCard.tsx + DiaryEventRow.tsx.",
    sources: [{ path: "components/hub/DiaryCard.tsx" }, { path: "components/hub/DiaryEventRow.tsx" }],
    render: () => (
      <Stage width={360}>
        <div className="agent-hover-row" style={{ display: "flex", alignItems: "center", gap: 11, padding: "10px 8px", borderRadius: 10 }}>
          <span style={{ width: 40, flexShrink: 0, textAlign: "center" }}>
            <span style={{ display: "block", fontSize: 16, fontWeight: 750, color: "var(--agent-text-primary)", lineHeight: 1 }}>24</span>
            <span style={{ display: "block", fontSize: 10, textTransform: "uppercase", letterSpacing: "0.04em", color: "var(--agent-text-muted)" }}>Nov</span>
          </span>
          <div style={{ minWidth: 0, flex: 1 }}>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary)" }}>Completion · 8 Chandler Court</p>
            <p style={{ margin: "1px 0 0", fontSize: 11, color: "var(--agent-text-muted)" }}>Altrincham · in 2 days</p>
          </div>
          <button className={buttonClasses({ variant: "outline", size: "sm" })}>Confirm</button>
        </div>
      </Stage>
    ),
  },

  /* ---- Empty states + prompts/banners that front the hub ---- */
  {
    id: "hub-empty-state",
    name: "Hub empty state",
    category: "empty-error",
    status: "implemented",
    keywords: ["empty state", "first run", "hub", "onboarding", "setup cards", "hero", "no sales"],
    summary: "The whole-hub empty state for an agency with no live sales — the coral-tint empty hero + a row of SetupCard explainers + a 'Finish setup' prompt card, all inside an agent-canon-cta scope so the CTAs are the canonical flat-coral primary / white secondary. A composition: every piece is a registered canonical (see Empty-state hero, Info-card, Horizontal prompt card). components/agent/HubEmptyState.tsx.",
    sources: [{ path: "components/agent/HubEmptyState.tsx" }, { path: "components/agent/SetupCard.tsx", note: "the explainers" }, { path: "components/agent/HeroArt.tsx", note: "illustration" }],
    render: () => (
      <Stage width={420}>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ borderRadius: 16, padding: "20px 22px", background: "linear-gradient(160deg, rgba(255,107,74,0.10), rgba(255,107,74,0.03))", border: "1px solid rgba(255,107,74,0.14)" }}>
            <p style={{ margin: 0, fontSize: 18, fontWeight: 750, color: "var(--agent-text-primary)" }}>Add your first sale</p>
            <p style={{ margin: "6px 0 12px", fontSize: 13, color: "var(--agent-text-muted)", lineHeight: 1.5, maxWidth: 320 }}>Bring a sale onto the system and we&apos;ll start chasing, updating clients and tracking the chain for you.</p>
            <button className={buttonClasses({ variant: "primary", size: "sm" })} style={{ "--foreground": CORAL, "--background": "#fff", gap: 6 } as CSSProperties}><Plus size={13} weight="bold" /> Add a sale</button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {[{ i: <ListChecksMini />, t: "Track every milestone" }, { i: <UsersThree size={16} weight="fill" color={CORAL} />, t: "Keep clients updated" }].map((c) => (
              <div key={c.t} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "12px 14px", borderRadius: 12, border: "1px solid var(--agent-border-subtle)", background: "var(--agent-surface, #fff)" }}>
                <span style={{ flexShrink: 0, display: "grid", placeItems: "center", width: 28, height: 28, borderRadius: 8, background: "rgba(255,107,74,0.10)" }}>{c.i}</span>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--agent-text-primary)", lineHeight: 1.4 }}>{c.t}</span>
              </div>
            ))}
          </div>
        </div>
      </Stage>
    ),
  },
  {
    id: "progression-owner-empty-state",
    name: "Progression-owner empty state",
    category: "empty-error",
    status: "implemented",
    keywords: ["empty state", "progression", "external business", "owner", "clients", "setup cards", "hero"],
    summary: "The empty-state variant for an external progression business with no client agencies yet — same canonical hero + SetupCard + agent-canon-cta composition as the hub empty state, with copy pitched at the progression owner (bring on your first client agency). components/agent/ProgressionOwnerEmptyState.tsx.",
    sources: [{ path: "components/agent/ProgressionOwnerEmptyState.tsx" }, { path: "components/agent/SetupCard.tsx" }],
    render: () => (
      <Stage width={420}>
        <div style={{ borderRadius: 16, padding: "20px 22px", background: "linear-gradient(160deg, rgba(255,107,74,0.10), rgba(255,107,74,0.03))", border: "1px solid rgba(255,107,74,0.14)" }}>
          <p style={{ margin: 0, fontSize: 18, fontWeight: 750, color: "var(--agent-text-primary)" }}>Bring on your first client</p>
          <p style={{ margin: "6px 0 12px", fontSize: 13, color: "var(--agent-text-muted)", lineHeight: 1.5, maxWidth: 320 }}>Invite an agency to your book and manage their sales from one place.</p>
          <button className={buttonClasses({ variant: "primary", size: "sm" })} style={{ "--foreground": CORAL, "--background": "#fff", gap: 6 } as CSSProperties}><Plus size={13} weight="bold" /> Add a client</button>
        </div>
      </Stage>
    ),
  },
  {
    id: "banner-grouped-inset",
    name: "Grouped-inset banner (payment block)",
    category: "notifications",
    status: "implemented",
    keywords: ["banner", "payment", "failed", "blocked", "alert", "grouped inset", "frosted", "billing", "warning", "danger"],
    summary: "The frosted grouped-inset alert banner — blurred glass material, a semantic-tinted fill glyph (amber warning / red danger), title + body, and a tinted 'Update card' link. Mirrors AgentBanner's system but is a standalone because its CTA is a navigation Link, not an onClick (documented in COMPONENT_LIBRARY_CATALOG §2.3). components/billing/PaymentBlockBanner.tsx.",
    sources: [{ path: "components/billing/PaymentBlockBanner.tsx" }, { path: "components/ui/Banner.tsx", note: "the onClick-CTA sibling (AgentBanner)" }],
    render: () => (
      <Stage width={460}>
        <div role="alert" style={{ background: "var(--agent-banner-mat-bg, rgba(255,255,255,0.55))", backdropFilter: "blur(24px) saturate(180%)", border: "1px solid var(--agent-banner-mat-border, rgba(45,24,16,0.10))", borderRadius: 18, boxShadow: "0 10px 30px rgba(15,26,46,0.10)", padding: "15px 17px", display: "flex", gap: 12, alignItems: "flex-start" }}>
          <span aria-hidden style={{ flexShrink: 0, marginTop: 1, color: "var(--agent-warning, #E0942E)", display: "flex" }}><WarningCircle size={19} weight="fill" /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary)", lineHeight: 1.35 }}>A payment failed. Please update your card.</p>
            <p style={{ margin: "3px 0 0", fontSize: 12, color: "var(--agent-text-secondary)", lineHeight: 1.5 }}>We couldn&apos;t collect your payment. We&apos;ll keep trying, but if it isn&apos;t resolved you won&apos;t be able to add new sales.</p>
          </div>
          <a style={{ flexShrink: 0, alignSelf: "center", whiteSpace: "nowrap", fontSize: 12, fontWeight: 600, color: "var(--agent-warning, #E0942E)", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 4 }}>Update card <ArrowRight size={12} weight="bold" className="agent-arrow-i" /></a>
        </div>
      </Stage>
    ),
  },
  {
    id: "payment-method-nudge",
    name: "Payment-method nudge banner",
    category: "notifications",
    status: "implemented",
    keywords: ["banner", "payment method", "add card", "nudge", "trial", "outsourced", "billing", "modal"],
    summary: "The hub nudge shown to directors who owe on an outsourced sale but have no card on file — a banner joined to an embedded card-capture modal (Stripe). The gate lives in the PaymentMethodNudge server component; the banner JSX + modal state live in TrialBannerWithModal. A documented non-AgentBanner banner (COMPONENT_LIBRARY_CATALOG §2.3).",
    sources: [{ path: "components/billing/PaymentMethodNudge.tsx", note: "server gate" }, { path: "components/billing/TrialBannerWithModal.tsx", note: "banner + modal" }],
    render: () => (
      <Stage width={460}>
        <div style={{ display: "flex", gap: 12, alignItems: "center", padding: "14px 16px", borderRadius: 16, border: "1px solid var(--agent-border-subtle)", background: "var(--agent-surface, #fff)" }}>
          <span style={{ flexShrink: 0, display: "grid", placeItems: "center", width: 34, height: 34, borderRadius: 9, background: "rgba(255,107,74,0.10)", color: CORAL }}><WarningCircle size={18} weight="fill" /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary)" }}>Add a payment method</p>
            <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--agent-text-muted)" }}>You have an outsourced sale ready to bill.</p>
          </div>
          <button className={buttonClasses({ variant: "primary", size: "sm" })} style={{ "--foreground": CORAL, "--background": "#fff" } as CSSProperties}>Add card</button>
        </div>
      </Stage>
    ),
  },
  {
    id: "email-setup-prompt",
    name: "Email-setup nudge card",
    category: "notifications",
    status: "implemented",
    keywords: ["email", "nudge", "sender", "prompt", "glass card", "director", "dismissible", "hub"],
    summary: "The dismissible director nudge at the top of the hub to send client emails from the agency's own address. A GlassCard in agent-canon-cta scope, now fully canonical: flat-coral primary (via scope) + arc ghost 'Not now' + .agent-link coral link + .agent-icon-btn round dismiss — every control references the library part, so a change to any canonical ripples here. (Before/after on /dev/components/compare/email-setup-prompt.) components/agent/EmailSetupPrompt.tsx.",
    sources: [{ path: "components/agent/EmailSetupPrompt.tsx" }],
    render: () => (
      <Stage width={460}>
        <div style={{ display: "flex", gap: 14, alignItems: "flex-start", padding: "16px 18px", borderRadius: 16, border: "1px solid var(--agent-border-subtle)", background: "var(--agent-surface, #fff)", boxShadow: "0 6px 20px rgba(0,0,0,0.05)" }}>
          <span style={{ flexShrink: 0, display: "grid", placeItems: "center", width: 34, height: 34, borderRadius: 9, background: "rgba(255,107,74,0.10)", color: CORAL }}><Envelope size={17} weight="fill" /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ margin: "0 0 3px", fontSize: 14, fontWeight: 700, color: "var(--agent-text-primary)" }}>Send emails from your own address</p>
            <p style={{ margin: "0 0 12px", fontSize: 13, lineHeight: 1.5, color: "var(--agent-text-muted)" }}>Connect your agency email and client updates will come directly from you.</p>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button className={buttonClasses({ variant: "primary", size: "sm" })} style={{ "--foreground": CORAL, "--background": "#fff" } as CSSProperties}>Set up my email</button>
              <button className={buttonClasses({ variant: "ghost", size: "sm" })}>Not now</button>
            </div>
          </div>
          <button className="agent-icon-btn agent-icon-btn-md" aria-label="Dismiss"><X size={14} weight="bold" /></button>
        </div>
      </Stage>
    ),
  },

  /* ---- Agent-shell chrome (the top bar + overlays that frame every page) ---- */
  {
    id: "shell-search",
    name: "Global search (⌘K palette)",
    category: "search",
    status: "implemented",
    keywords: ["search", "command palette", "cmd k", "global", "overlay", "spotlight", "find", "shell", "chrome"],
    summary: "The agent app's one command palette — a ⌘K full-screen overlay (frosted backdrop, centred input, grouped results with ContactAvatar / PropertyThumb). A singleton, so it IS the canonical: there is one search across the app. components/layout/AgentGlobalSearch.tsx (+ AgentMobileSearch for the compact trigger).",
    sources: [{ path: "components/layout/AgentGlobalSearch.tsx" }, { path: "components/layout/AgentMobileSearch.tsx", note: "mobile trigger" }],
    render: () => (
      <Stage width={420}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", borderRadius: 12, border: "1px solid var(--agent-border-subtle)", background: "var(--agent-surface, #fff)" }}>
          <MagnifyingGlass size={17} color="var(--agent-text-muted)" />
          <span style={{ flex: 1, fontSize: 13.5, color: "var(--agent-text-muted)" }}>Search files, people, chains…</span>
          <kbd style={{ fontSize: 11, fontWeight: 600, color: "var(--agent-text-muted)", border: "1px solid var(--agent-border-subtle)", borderRadius: 6, padding: "2px 6px", fontFamily: "inherit" }}>⌘K</kbd>
        </div>
      </Stage>
    ),
  },
  {
    id: "shell-bell",
    name: "Notifications bell + panel",
    category: "notifications",
    status: "implemented",
    keywords: ["bell", "notifications", "alerts", "popover", "panel", "shell", "chrome", "unread"],
    summary: "The top-bar notifications bell and its dropdown — built on the canonical Popover, with Pill (unread count), UserAvatar / ActorAvatar rows and a LinkArrow footer. A canonical composition, not a bespoke menu. components/layout/AgentBell.tsx.",
    sources: [{ path: "components/layout/AgentBell.tsx" }, { path: "components/ui/Popover.tsx", note: "the menu surface" }],
    render: () => (
      <Stage>
        <div style={{ position: "relative", display: "inline-flex" }}>
          <button className="agent-icon-btn agent-icon-btn-md" aria-label="Notifications"><BellRinging size={18} weight="regular" /></button>
          <span style={{ position: "absolute", top: -2, right: -2, minWidth: 16, height: 16, borderRadius: 999, background: CORAL, color: "#fff", fontSize: 10, fontWeight: 700, display: "grid", placeItems: "center", padding: "0 4px" }}>3</span>
        </div>
      </Stage>
    ),
  },
  {
    id: "shell-view-toggle",
    name: "View toggle (All / Mine)",
    category: "tabs",
    status: "implemented",
    keywords: ["view toggle", "all", "mine", "segmented", "scope", "files", "shell", "chrome"],
    summary: "The personal All-files / Just-mine scope toggle in the top bar — the canonical arc SegmentedControl with agent tokens mapped (coral selection pill that glides on a morph spring). Re-scopes every list at once. components/layout/ViewModeToggle.tsx → arc SegmentedControl.",
    sources: [{ path: "components/layout/ViewModeToggle.tsx" }, { path: "components/arc/segmented-control/segmented-control.tsx", note: "the canonical control" }],
    render: () => (
      <Stage>
        <div style={{ display: "inline-flex", gap: 2, padding: 3, borderRadius: 11, background: "rgba(15,23,42,0.05)" }}>
          <span style={{ fontSize: 13, fontWeight: 600, padding: "5px 14px", borderRadius: 9, background: "var(--agent-coral-deep, #FF6B4A)", color: "#fff", boxShadow: "0 2px 6px rgba(255,107,74,0.30)" }}>All</span>
          <span style={{ fontSize: 13, fontWeight: 600, padding: "5px 14px", borderRadius: 9, color: "var(--agent-text-secondary)" }}>Mine</span>
        </div>
      </Stage>
    ),
  },
  {
    id: "shell-theme-controls",
    name: "Theme controls (mode + aurora)",
    category: "toggles",
    status: "implemented",
    keywords: ["theme", "dark mode", "contrast", "aurora", "opacity", "toggle", "shell", "chrome", "appearance"],
    summary: "The appearance controls in the shell — ThemeModeToggle (light / dark / high-contrast) and AuroraOpacityControl (dims the iridescent WebGL backdrop). The agent app's theming surface. components/theme/ThemeModeToggle.tsx + components/agent/AuroraOpacityControl.tsx.",
    sources: [{ path: "components/theme/ThemeModeToggle.tsx" }, { path: "components/agent/AuroraOpacityControl.tsx" }],
    render: () => (
      <Stage>
        <div style={{ display: "inline-flex", gap: 2, padding: 3, borderRadius: 11, background: "rgba(15,23,42,0.05)" }}>
          {["Light", "Dark", "Contrast"].map((t, i) => (
            <span key={t} style={{ fontSize: 12.5, fontWeight: 600, padding: "5px 12px", borderRadius: 9, background: i === 0 ? "var(--agent-surface, #fff)" : "transparent", color: i === 0 ? "var(--agent-text-primary)" : "var(--agent-text-secondary)", boxShadow: i === 0 ? "0 1px 3px rgba(0,0,0,0.10)" : "none" }}>{t}</span>
          ))}
        </div>
      </Stage>
    ),
  },
  {
    id: "shell-user-menu",
    name: "User menu",
    category: "navigation",
    status: "implemented",
    keywords: ["user menu", "account", "avatar", "sign out", "profile", "dropdown", "shell", "chrome"],
    summary: "The account menu anchored to the user's avatar in the nav rail — UserAvatar trigger + a dropdown of account / settings / sign-out rows on the shared agent-hover-row. Inline in AgentShell. Grandfathered as a positioned dropdown (not the canon Popover) — a working chrome singleton; migration deferred per Law 19.",
    sources: [{ path: "components/layout/AgentShell.tsx", note: "avatar + dropdown (inline)" }, { path: "components/ui/Avatar.tsx", note: "UserAvatar trigger" }],
    render: () => (
      <Stage width={240}>
        <div style={{ borderRadius: 12, border: "1px solid var(--agent-border-subtle)", background: "var(--agent-surface, #fff)", padding: 6, boxShadow: "0 8px 24px rgba(0,0,0,0.10)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px" }}>
            <span style={{ width: 26, height: 26, borderRadius: 999, background: CORAL, color: "#fff", display: "grid", placeItems: "center", fontSize: 11, fontWeight: 700 }}>EA</span>
            <span style={{ fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary)" }}>Ellis Askey</span>
          </div>
          {["Account", "Settings", "Sign out"].map((r) => (
            <div key={r} className="agent-hover-row" style={{ fontSize: 13, color: "var(--agent-text-secondary)", padding: "8px 10px", borderRadius: 8 }}>{r}</div>
          ))}
        </div>
      </Stage>
    ),
  },
  {
    id: "shell-recently-viewed",
    name: "Recently-viewed menu",
    category: "navigation",
    status: "implemented",
    keywords: ["recently viewed", "history", "recent files", "menu", "thumb", "shell", "chrome"],
    summary: "The top-bar recently-viewed files menu — a positioned panel listing the last files opened, each a PropertyThumb + address row. Uses the canonical PropertyThumb; the panel itself is a positioned singleton (grandfathered, not the canon Popover). components/layout/RecentlyViewedMenu.tsx.",
    sources: [{ path: "components/layout/RecentlyViewedMenu.tsx" }, { path: "components/ui/PropertyThumb.tsx", note: "the thumb" }],
    render: () => (
      <Stage width={280}>
        <div style={{ borderRadius: 12, border: "1px solid var(--agent-border-subtle)", background: "var(--agent-surface, #fff)", padding: 6, boxShadow: "0 8px 24px rgba(0,0,0,0.10)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 7, padding: "6px 10px 8px", fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--agent-text-muted)" }}><Clock size={13} /> Recently viewed</div>
          {["8 Chandler Court", "22 Rothamsted Avenue"].map((a) => (
            <div key={a} className="agent-hover-row" style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 10px", borderRadius: 8 }}>
              <span style={{ width: 30, height: 30, borderRadius: 8, background: "rgba(45,24,16,0.05)", color: "var(--agent-text-muted)", display: "grid", placeItems: "center", flexShrink: 0 }}><House size={15} weight="fill" /></span>
              <span style={{ fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary)" }}>{a}</span>
            </div>
          ))}
        </div>
      </Stage>
    ),
  },
  {
    id: "quick-action-dock",
    name: "Quick-action dock",
    category: "navigation",
    status: "implemented",
    keywords: ["quick action", "dock", "new note", "new email", "floating", "pill", "shell", "chrome", "founder"],
    summary: "The floating glass quick-action pill (New note / New email) docked in the shell — founder-gated while it lands. A glass pill that expands to its actions. components/quick-dock/QuickActionDock.tsx.",
    sources: [{ path: "components/quick-dock/QuickActionDock.tsx" }],
    render: () => (
      <Stage>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 2, padding: 5, borderRadius: 999, background: "rgba(255,255,255,0.72)", backdropFilter: "blur(14px)", border: "1px solid var(--agent-border-subtle)", boxShadow: "0 8px 24px rgba(0,0,0,0.10)" }}>
          <button className={buttonClasses({ variant: "ghost", size: "sm" })} style={{ gap: 6, borderRadius: 999 }}><NotePencil size={14} weight="bold" /> Note</button>
          <button className={buttonClasses({ variant: "ghost", size: "sm" })} style={{ gap: 6, borderRadius: 999 }}><Envelope size={14} weight="bold" /> Email</button>
        </div>
      </Stage>
    ),
  },
  {
    id: "shell-toaster",
    name: "Toasts (toaster)",
    category: "notifications",
    status: "implemented",
    keywords: ["toast", "toaster", "snackbar", "feedback", "confirmation", "notification", "shell", "chrome"],
    summary: "The app-wide toast system — AgentToaster mounts in the shell and renders the canonical Toast (success / info / error, auto-dismiss, stacked). The one confirmation-feedback surface. components/layout/AgentToaster.tsx + components/layout/Toast.tsx.",
    sources: [{ path: "components/layout/AgentToaster.tsx" }, { path: "components/layout/Toast.tsx", note: "the canonical toast" }],
    render: () => (
      <Stage width={360}>
        <div style={{ display: "flex", alignItems: "center", gap: 11, padding: "12px 14px", borderRadius: 12, background: "var(--agent-surface, #fff)", border: "1px solid var(--agent-border-subtle)", boxShadow: "0 10px 30px rgba(0,0,0,0.14)" }}>
          <span style={{ flexShrink: 0, color: "var(--agent-success, #16a34a)", display: "flex" }}><WarningCircle size={18} weight="fill" /></span>
          <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary)" }}>Update sent to the seller</span>
          <button className="agent-icon-btn agent-icon-btn-sm" aria-label="Dismiss"><X size={13} weight="bold" /></button>
        </div>
      </Stage>
    ),
  },
];

/* A tiny inline glyph for the empty-state specimen (ListChecks is not in the
   gallery's icon import set; this keeps the import surface small). */
function ListChecksMini() {
  return <PaperPlaneTilt size={16} weight="fill" color={CORAL} />;
}

/* Reminder-row variants — the same needs-you row across the urgency groups the
   reminders list actually renders (overdue / due today / coming up / escalated).
   The entry used to show only the overdue case. */
const REMINDER_ROWS: { id: string; label: string; title: string; who: string; explain: string; chaseLine: string; due: string; dueColor: string; escalated: boolean }[] = [
  { id: "overdue", label: "Overdue", title: "Searches ordered by Bude Nathan Iwanier LLP", who: "Bude Nathan Iwanier LLP", explain: "Bude Nathan Iwanier LLP need to order the property searches so this part of the legal work can move forward.", chaseLine: "↻ Chased 6 times · No reply yet", due: "Was due 19 Nov", dueColor: "#9a938a", escalated: false },
  { id: "due-today", label: "Due today", title: "Mortgage offer from Halifax", who: "the buyer", explain: "We're waiting on the buyer's mortgage offer. A nudge today keeps it at the top of their list.", chaseLine: "↻ Chased 2 times", due: "Due today", dueColor: "var(--agent-warning)", escalated: false },
  { id: "coming-up", label: "Coming up", title: "Draft contract to the buyer's solicitor", who: "your solicitor", explain: "Your solicitor is preparing the draft contract pack. Nothing to do yet, we'll chase when it's due.", chaseLine: "Not chased yet", due: "Due 28 Nov", dueColor: "#9a938a", escalated: false },
  { id: "escalated", label: "Escalated", title: "Replies to enquiries from the seller's solicitor", who: "the seller's solicitor", explain: "The seller's solicitor hasn't replied to the enquiries despite repeated chases. This is now holding up exchange.", chaseLine: "Chased 9 times · No reply yet", due: "Was due 12 Nov", dueColor: "var(--agent-danger)", escalated: true },
];
function renderReminderRow(s: (typeof REMINDER_ROWS)[number]) {
  return (
    <Stage width={440}>
      <div style={{ display: "flex", alignItems: "stretch", gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ margin: 0, fontSize: 13, fontWeight: 660, color: "var(--agent-text-primary)" }}>{s.title}</p>
          <p style={{ margin: "2px 0 0", fontSize: 11.5, color: "var(--agent-text-muted)" }}>Chasing <b style={{ fontWeight: 600, color: "var(--agent-text-secondary)" }}>{s.who}</b></p>
          <p style={{ margin: "7px 0 0", fontSize: 11.5, lineHeight: 1.5, color: "var(--agent-text-muted)", background: "var(--agent-surface-glass)", borderRadius: 8, padding: "6px 10px", boxShadow: "0 1px 2px rgba(15,23,42,0.06)" }}>{s.explain}</p>
          <p style={{ margin: "7px 0 0", fontSize: 11, fontWeight: 500, color: s.escalated ? "var(--agent-danger)" : "var(--agent-text-muted)" }}>{s.escalated ? "⚑ " : ""}{s.chaseLine}</p>
        </div>
        <div style={{ flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 10, borderLeft: "0.5px solid var(--agent-border-subtle)", paddingLeft: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button className={buttonClasses({ variant: "secondary", size: "sm" })} style={{ padding: "0 9px" }} aria-label="Snooze"><AnimatedClock size={14} /></button>
            <button className={buttonClasses({ variant: "primary", size: "sm" })} style={{ "--foreground": CORAL, "--background": "#fff" } as CSSProperties}>Chase</button>
          </div>
          <span style={{ fontSize: 11.5, color: s.dueColor }}>{s.due}</span>
        </div>
      </div>
    </Stage>
  );
}

/* Reminders (/agent/work-queue) canonical pass — the parts registered from that
   page's alignment review. */
const REMINDERS_ENTRIES: ComponentEntry[] = [
  {
    id: "count-pill",
    name: "Count pill (live count badge)",
    category: "badges",
    status: "implemented",
    keywords: ["count", "pill", "badge", "live", "dot", "section", "needs you", "autopilot", "reminders"],
    summary: "The canonical count badge — a tinted pill with a live pulsing dot, for section / group counts that update (\"5 needs you\", \"49 on autopilot\"). Deliberately distinct from the plain Pill: the dot signals a live, changing count. Tones map to the semantic set (danger / warning / muted). Live render of components/ui/CountPill.tsx.",
    sources: [{ path: "components/ui/CountPill.tsx" }, { path: "components/reminders/AgentRemindersList.tsx", note: "section bars" }],
    render: () => (
      <Stage>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <CountPill tone="danger">5 needs you</CountPill>
          <CountPill tone="warning">3 coming up</CountPill>
          <CountPill tone="muted">49 on autopilot</CountPill>
        </div>
      </Stage>
    ),
  },
  {
    id: "animated-clock",
    name: "Animated clock icon",
    category: "motion",
    status: "implemented",
    keywords: ["animated", "clock", "icon", "snooze", "reschedule", "tick", "hover", "motion"],
    summary: "Canonical animated clock icon. The animation lives on the ICON, not the button: drop it in any canonical button/link and its hand sweeps on hover / keyboard-focus via one shared rule (\"an AnimatedClock inside a hovered/focused button ticks\") — no per-button class. Replaced the hand-rolled rem-clock-btn (reminders snooze) + chase-resched-btn (hub reschedule). Respects reduced-motion. Hover the button to see it tick. Live render of components/ui/AnimatedClock.tsx.",
    sources: [{ path: "components/ui/AnimatedClock.tsx" }, { path: "components/ui/AnimatedClock.module.css", note: "the shared hover rule" }],
    render: () => (
      <Stage>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <button className={buttonClasses({ variant: "secondary", size: "sm" })} style={{ padding: "0 9px" }} aria-label="Snooze"><AnimatedClock size={14} /></button>
          <span style={{ fontSize: 12.5, color: "#9a938a" }}>hover me — the hand ticks</span>
        </div>
      </Stage>
    ),
  },
  {
    id: "countdown-strip",
    name: "Countdown strip (auto-chase)",
    category: "notifications",
    status: "implemented",
    keywords: ["countdown", "auto-chase", "autopilot", "timer", "live", "success", "strip", "reminders"],
    summary: "The success-toned live status strip — a leading clock, a live \"Auto-chase tomorrow at 9:30am · 32h\" time, and a trailing action. Used on autopilot reminder rows. Registered as a canonical CountdownStrip (the source AutoChaseCountdown ticks via a client timer). Pattern shown here; the live component is components/reminders/AutoChaseCountdown.tsx.",
    sources: [{ path: "components/reminders/AutoChaseCountdown.tsx" }],
    render: () => (
      <Stage width={360}>
        <div style={{ display: "flex", alignItems: "center", gap: 7, padding: "6px 10px", borderRadius: 9, background: "var(--agent-success-bg)", border: "0.5px solid var(--agent-success-border-strong)", fontSize: 11.5, color: "var(--agent-text-secondary)" }}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--agent-success)" strokeWidth="2.4" strokeLinecap="round" aria-hidden><circle cx="12" cy="12" r="8.5" /><line x1="12" y1="12" x2="15" y2="12" /><line x1="12" y1="12" x2="12" y2="6.5" /></svg>
          <span style={{ fontVariantNumeric: "tabular-nums" }}><span style={{ fontWeight: 500 }}>Auto-chase</span> tomorrow at 9:30am · 32h 08m 39s</span>
          <span style={{ marginLeft: "auto", fontSize: 11.5, fontWeight: 700, color: "var(--agent-success)" }}>View</span>
        </div>
      </Stage>
    ),
  },
  {
    id: "reminder-row",
    name: "Reminder row (needs-you)",
    category: "rows",
    status: "implemented",
    keywords: ["reminder", "row", "chase", "needs you", "work queue", "explanation", "status", "reminders"],
    summary: "The needs-you reminder row — title, a \"Chasing {who}\" line, an explanation box (surface-glass + shadow), a chase-count status line and an escalation flag, with a right-hand action + due-date column divided by a hairline. Registered as a canonical ReminderRow composition (currently inline in AgentRemindersList). Pattern shown here.",
    sources: [{ path: "components/reminders/AgentRemindersList.tsx", note: "needs-you row (inline)" }],
    render: () => renderReminderRow(REMINDER_ROWS[0]),
    variants: REMINDER_ROWS.map((s) => ({ id: s.id, label: s.label, render: () => renderReminderRow(s) })),
  },
  {
    id: "semantic-tones",
    name: "Semantic urgency tones",
    category: "badges",
    status: "implemented",
    keywords: ["semantic", "urgency", "danger", "warning", "escalated", "colour", "tokens", "reminders"],
    summary: "The urgency semantic tokens in use — danger (escalated / overdue), warning (due today), muted (coming up), and the coral escalation flag. These are canonical semantic-token usages (--agent-danger / --agent-warning / --agent-text-muted): the colour carries the urgency meaning, so it is kept, never flattened to the brand coral.",
    sources: [{ path: "app/agent/styles/agent-system.css", note: "semantic tokens" }, { path: "components/reminders/AgentRemindersList.tsx", note: "GROUP_CONFIG tones" }],
    render: () => (
      <Stage width={360}>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <CountPill tone="danger">Escalated</CountPill>
            <CountPill tone="danger">Overdue</CountPill>
            <CountPill tone="warning">Due today</CountPill>
            <CountPill tone="muted">Coming up</CountPill>
          </div>
          <p style={{ margin: 0, fontSize: 11, fontWeight: 500, color: "var(--agent-danger)" }}>⚑ Auto-escalated, no response after repeated chases</p>
        </div>
      </Stage>
    ),
  },
];

/* Enquiries (/agent/enquiries) canonical pass — the parts kept as-is and registered. */
const ENQUIRIES_ENTRIES: ComponentEntry[] = [
  {
    id: "stat-cards",
    name: "Summary stat cards",
    category: "cards",
    status: "implemented",
    keywords: ["stat", "cards", "summary", "tiles", "overview", "icon circle", "enquiries"],
    summary: "The canonical summary-tile row — a fixed grid of glass cards, each an icon circle + value + label + sub, tone-mapped (coral / warning / info / neutral / danger / success). 4-up desktop, 2-up tablet/phone. The Enquiries overview + other dashboards use it. Live render of components/ui/StatCards.tsx.",
    sources: [{ path: "components/ui/StatCards.tsx" }],
    render: () => (
      <Stage width={460}>
        <StatCards ariaLabel="Summary" cards={[
          { key: "a", icon: <ChatCircleDotsI size={22} weight="regular" />, tone: "coral", value: "13", label: "In enquiries", sub: "6 with sellers" },
          { key: "b", icon: <WarningCircleI size={22} weight="fill" />, tone: "warning", value: "1", label: "Need checking", sub: "Overdue" },
          { key: "c", icon: <PaperPlaneTiltI size={22} weight="regular" />, tone: "info", value: "10", label: "Awaiting replies", sub: "With a solicitor" },
        ]} />
      </Stage>
    ),
    variants: [
      { id: "all-tones", label: "All six tones", render: () => (
        <Stage width={760}>
          <StatCards ariaLabel="Tones" cards={[
            { key: "coral", icon: <ChatCircleDotsI size={22} weight="regular" />, tone: "coral", value: "13", label: "In enquiries", sub: "Coral" },
            { key: "info", icon: <PaperPlaneTiltI size={22} weight="regular" />, tone: "info", value: "10", label: "Awaiting replies", sub: "Info" },
            { key: "warning", icon: <WarningCircleI size={22} weight="fill" />, tone: "warning", value: "1", label: "Need checking", sub: "Warning" },
            { key: "danger", icon: <WarningCircleI size={22} weight="fill" />, tone: "danger", value: "2", label: "At risk", sub: "Danger" },
            { key: "success", icon: <CheckCircleI size={22} weight="fill" />, tone: "success", value: "8", label: "Exchanged", sub: "Success" },
            { key: "neutral", icon: <CalendarBlankI size={22} weight="regular" />, tone: "neutral", value: "24", label: "Total files", sub: "Neutral" },
          ]} />
        </Stage>
      ) },
    ],
  },
  {
    id: "enq-status-tag",
    name: "Status tag (enquiries)",
    category: "badges",
    status: "implemented",
    keywords: ["status", "tag", "pill", "enquiries", "overdue", "chase again", "reviewing", "tone"],
    summary: "The enquiries status tag — a tinted tag with a leading state icon, four tones (danger overdue / amber chase-again / green reviewing / blue awaiting). A distinct status-tag kept as its own canonical (not the plain Pill); the colour carries the triage state. .enq-pill2 / .enq-pill-{tone} in agent-system.css.",
    sources: [{ path: "app/agent/styles/agent-system.css", note: ".enq-pill2" }, { path: "components/enquiries/EnquiriesTriageList.tsx", note: "statusPill()" }],
    render: () => (
      <Stage width={420}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <span className="enq-pill2 enq-pill-danger"><WarningCircleI size={12} weight="fill" />Replies overdue</span>
          <span className="enq-pill2 enq-pill-amber"><CalendarBlankI size={12} />Chase again</span>
          <span className="enq-pill2 enq-pill-green"><CheckCircleI size={12} weight="fill" />Being reviewed</span>
          <span className="enq-pill2 enq-pill-blue"><ClockCountdownI size={12} />Awaiting replies</span>
        </div>
      </Stage>
    ),
  },
  {
    id: "chase-bar",
    name: "Court chase-bar",
    category: "progress",
    status: "implemented",
    keywords: ["chase bar", "court", "handover", "slider", "progress", "ball", "escalate", "hold", "enquiries"],
    summary: "The court-handover progress bar — a clear ball on the side the enquiries sit with, a coloured fill growing toward the other side (coral chase 0–7 days → red escalate → blue holding to a date), draggable to hand over with a staged dance. The dynamic stage colour is the signal. Live render of components/enquiries/ChaseBar.tsx.",
    sources: [{ path: "components/enquiries/ChaseBar.tsx" }],
    render: () => (
      <Stage width={340}>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div><span style={{ display: "block", fontSize: 10, textTransform: "uppercase", letterSpacing: "0.05em", color: "#9a938a", marginBottom: 6 }}>Chase (coral)</span><ChaseBar stage="chase" progress={0.45} isSeller /></div>
          <div><span style={{ display: "block", fontSize: 10, textTransform: "uppercase", letterSpacing: "0.05em", color: "#9a938a", marginBottom: 6 }}>Escalate (red)</span><ChaseBar stage="escalate" progress={0.92} isSeller={false} /></div>
          <div><span style={{ display: "block", fontSize: 10, textTransform: "uppercase", letterSpacing: "0.05em", color: "#9a938a", marginBottom: 6 }}>Hold (blue)</span><ChaseBar stage="hold" progress={0.5} isSeller /></div>
        </div>
      </Stage>
    ),
  },
  {
    id: "enq-timeline",
    name: "Chase-history timeline",
    category: "rows",
    status: "implemented",
    keywords: ["timeline", "history", "chase", "activity", "dots", "enquiries", "log"],
    summary: "The chase-history timeline in the enquiry expand drawer — a dot (tone-coloured by event) + date + label per row. Token-based dots and typography; registered as-is. .enq-timeline / .enq-dot / .enq-tl-* in agent-system.css.",
    sources: [{ path: "app/agent/styles/agent-system.css", note: ".enq-timeline" }, { path: "components/enquiries/EnquiriesTriageList.tsx", note: "ExpandedDetail" }],
    render: () => (
      <Stage width={340}>
        <ul className="enq-timeline">
          {[["Wed 4 Nov", "Chased · Ellis Askey", "coral"], ["Wed 4 Nov", "Whose-court corrected · Ellis Askey", "neutral"], ["Mon 19 Oct", "Chased · Ellis Askey", "coral"], ["Mon 5 Oct", "Chase email sent", "coral"]].map(([d, l, t], i) => (
            <li key={i}><span className={`enq-dot enq-dot-${t}`} /><span className="enq-tl-date">{d}</span><span className="enq-tl-label">{l}</span></li>
          ))}
        </ul>
      </Stage>
    ),
  },
];

/* To-Do (/agent/to-do) canonical pass — the parts kept as-is and registered. */
function TodoTabsSpec() {
  const [active, setActive] = useState("todo");
  return (
    <div style={{ width: "100%" }}>
      <TodoTabs tabs={[{ key: "todo", label: "Internal", count: 18 }, { key: "agents", label: "From agents" }, { key: "reviews", label: "Reviews", count: 1 }]} active={active} onChange={setActive} glassId="todo-tabs-gallery" glassLabel="Gallery · tabs"><span /></TodoTabs>
    </div>
  );
}
function TaskCheckSpec({ done = false, tone = "info" }: { done?: boolean; tone?: "info" | "warning" }) {
  const [hovered, setHovered] = useState(false);
  const border = done ? "none" : `1.5px solid ${hovered ? "var(--agent-success)" : tone === "warning" ? "var(--agent-warning)" : "var(--agent-info-border)"}`;
  return (
    <button className="agent-circle-btn" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} aria-label={done ? "Reopen" : "Mark as done"}
      style={{ width: 18, height: 18, borderRadius: "50%", border, background: done ? "var(--agent-success)" : "transparent", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", transition: "background 150ms", position: "relative" }}>
      {done ? (
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
      ) : (
        <svg className={`todo-hover-tick${hovered ? " todo-hover-tick-show" : ""}`} width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="var(--agent-success)" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" style={{ position: "absolute" }}><polyline className="todo-tick-path" points="20 6 9 17 4 12" /></svg>
      )}
    </button>
  );
}
const TODO_ENTRIES: ComponentEntry[] = [
  {
    id: "todo-tabs",
    name: "To-Do tab row (count tabs)",
    category: "tabs",
    status: "implemented",
    keywords: ["tabs", "segmented", "count", "pill", "to-do", "internal", "reviews", "glass"],
    summary: "The To-Do page tab row — glass segmented tabs with count pills + an action slot (Add). A richer sibling of the arc SegmentedControl (counts + action). The selection cross-fades on change. Live render of components/agent/TodoTabs.tsx.",
    sources: [{ path: "components/agent/TodoTabs.tsx" }],
    render: () => <Stage width={460}><TodoTabsSpec /></Stage>,
  },
  {
    id: "section-header",
    name: "Section header (icon + title + sub)",
    category: "navigation",
    status: "implemented",
    keywords: ["section header", "icon circle", "title", "subtitle", "count", "to-do"],
    summary: "The section header — an icon in a coral-tinted circle, a title + subtitle, and an optional glassed count pill. Used atop To-Do sections and the no-comms card. Live render of components/agent/SectionHeader.tsx.",
    sources: [{ path: "components/agent/SectionHeader.tsx" }],
    render: () => <Stage width={420}><div style={{ width: "100%" }}><SectionHeader icon={<ListChecksI size={22} weight="regular" />} title="Internal to-dos" subtitle="Your team's notes and follow-ups." /></div></Stage>,
  },
  {
    id: "empty-state-animated",
    name: "Empty state (animated)",
    category: "empty-error",
    status: "implemented",
    keywords: ["empty state", "animated", "crossfade", "morph", "icon", "cta", "arc", "all clear"],
    summary: "The canonical animated empty state — a crossfading icon, a title + description that morph/spring in when the content changes, and an optional action button. Theme-aware, respects reduced-motion. For in-card empty lists (To-Do, etc.). Live render of components/arc/empty-state/empty-state.tsx.",
    sources: [{ path: "components/arc/empty-state/empty-state.tsx" }],
    render: () => (
      <Stage width={420}>
        <div style={{ width: "100%" }}>
          <EmptyState icon={<ListChecksI size={24} weight="regular" />} title="All clear" description="Nothing on your list right now." action={<button className={buttonClasses({ variant: "primary", size: "sm" })} style={{ ["--foreground" as string]: CORAL, ["--background" as string]: "#fff" } as CSSProperties}>+ Add to-do</button>} />
        </div>
      </Stage>
    ),
  },
  {
    id: "task-check",
    name: "Task checkbox (circle + hover tick)",
    category: "toggles",
    status: "implemented",
    keywords: ["checkbox", "circle", "toggle", "task", "to-do", "tick", "hover", "done"],
    summary: "The 18px circle task toggle — an empty ring that hovers a draw-on tick, fills green with a check when done, and spins while saving. Tinted per owner (info / warning). agent-circle-btn + the todo-hover-tick draw animation. Hover the open one.",
    sources: [{ path: "app/agent/styles/agent-system.css", note: ".agent-circle-btn / .todo-hover-tick" }, { path: "components/agent/AgentTodoList.tsx" }],
    render: () => (
      <Stage>
        <div style={{ display: "flex", gap: 22, alignItems: "center" }}>
          <div style={{ textAlign: "center" }}><TaskCheckSpec tone="info" /><span style={{ display: "block", fontSize: 10, color: "#9a938a", marginTop: 6 }}>open (hover)</span></div>
          <div style={{ textAlign: "center" }}><TaskCheckSpec tone="warning" /><span style={{ display: "block", fontSize: 10, color: "#9a938a", marginTop: 6 }}>progressor</span></div>
          <div style={{ textAlign: "center" }}><TaskCheckSpec done /><span style={{ display: "block", fontSize: 10, color: "#9a938a", marginTop: 6 }}>done</span></div>
        </div>
      </Stage>
    ),
  },
];

/* Interactive filter-checkbox demo — faithful to the real FilterCheckbox: a
   rounded box that fills coral and springs on check, with the canonical
   AnimatedTick drawing its stroke in. Click to toggle. */
function FilterCheckboxSpec({ initial = true, label = "Awaiting reply" }: { initial?: boolean; label?: string }) {
  const [on, setOn] = useState(initial);
  return (
    <div style={{ width: 200 }}>
      <FilterCheckbox checked={on} label={label} onChange={setOn} />
    </div>
  );
}

/* The compact collapsible filter rail — faithful to the real Updates rail
   (components/comms/CommsActivityFeed.tsx: cf-rail + RailSection). A glass card
   of facet sections, each a header (optional CountBadge + caret) over a list of
   real FilterCheckboxes, with a "Showing X of Y · Clear" footer. Interactive. */
// Live render of the real FilterRail component.
function FilterRailSpec() {
  const [sel, setSel] = useState<Record<string, Set<string>>>({ type: new Set(["m"]), who: new Set(), side: new Set() });
  const mk = (key: string) => (k: string) => setSel((p) => { const n = new Set(p[key]); if (n.has(k)) n.delete(k); else n.add(k); return { ...p, [key]: n }; });
  const groups: FilterRailGroup[] = [
    { key: "type", heading: "Type", options: [{ key: "m", label: "Milestones" }, { key: "n", label: "Notes" }, { key: "e", label: "Emails" }, { key: "u", label: "Uploads" }], selected: sel.type, onToggle: mk("type") },
    { key: "who", heading: "Who", options: [{ key: "you", label: "You" }, { key: "clients", label: "Clients" }, { key: "sol", label: "Solicitors" }], selected: sel.who, onToggle: mk("who") },
    { key: "side", heading: "Side", options: [{ key: "seller", label: "Seller" }, { key: "buyer", label: "Buyer" }], selected: sel.side, onToggle: mk("side") },
  ];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ width: 236 }}><FilterRail groups={groups} /></div>
      <div><span style={LBL}>Mobile fallback — dropdowns</span><FilterDropdowns groups={groups} /></div>
    </div>
  );
}

const COMMS_ENTRIES: ComponentEntry[] = [
  {
    id: "filter-rail",
    name: "Filter rail (compact collapsible)",
    category: "search",
    status: "implemented",
    keywords: ["filter", "rail", "sidebar", "facet", "collapsible", "disclosure", "checkbox", "dropdown", "updates", "comms", "type", "who", "side", "stage"],
    summary: "The real shared FilterRail component — a glass card of collapsible facet sections (each a header with an optional count badge + caret over FilterCheckboxes), plus a mobile dropdown fallback (FilterDropdowns). Group headers use the quieter hover-shade; the caret is the real icon. Live render of components/ui/FilterRail.tsx. Click a section to expand.",
    sources: [{ path: "components/ui/FilterRail.tsx" }, { path: "components/comms/CommsActivityFeed.tsx", note: "the Updates filter rail (first consumer)" }],
    exceptions: [{ title: "A different collapsing section than the big one", detail: "There's another collapsing-section style used for the Updates day groups, which gives each section its own wide bar with lots of breathing room. That's too spread out for a tight sidebar, so this filter rail keeps all its options packed neatly inside one card.", source: "components/ui/SectionDisclosure.tsx", scope: "specific" }],
    render: () => <Stage width={300}><FilterRailSpec /></Stage>,
  },
  {
    id: "icon-chip",
    name: "Icon chip (tinted circle)",
    category: "badges",
    status: "implemented",
    keywords: ["icon", "chip", "circle", "tinted", "marker", "leading", "price", "reply", "notification", "document", "updates"],
    summary: "A small tone-tinted circle holding an icon — the leading marker for non-people list items (a price change, reply, notification, upload). Pairs with the 26px ActorAvatar so mixed lists line up. Tones: info / coral / success / warning / muted. Live render of components/ui/IconChip.tsx.",
    sources: [{ path: "components/ui/IconChip.tsx" }, { path: "components/comms/CommsActivityFeed.tsx", note: "Updates feed kind markers" }],
    render: () => (
      <Stage>
        <div style={{ display: "flex", gap: 12 }}>
          <IconChip tone="info"><TagI size={14} weight="regular" /></IconChip>
          <IconChip tone="coral"><ChatCircleII size={14} weight="regular" /></IconChip>
          <IconChip tone="success"><CheckCircleI size={14} weight="regular" /></IconChip>
          <IconChip tone="muted"><Clock size={14} weight="regular" /></IconChip>
        </div>
      </Stage>
    ),
  },
  {
    id: "activity-row",
    name: "Activity row (in-card list row)",
    category: "rows",
    status: "implemented",
    keywords: ["activity", "row", "list", "feed", "avatar", "sentence", "time", "divider", "updates"],
    summary: "A quiet in-card list row — a leading marker (Avatar or IconChip), a main sentence, an optional meta eyebrow + secondary line, and a relative time, divided by a hairline. For rows INSIDE a card (the Updates feed), not standalone bordered rows (that's FeedRowShell). Type sizes are design tokens. Live render of components/ui/ActivityRow.tsx.",
    sources: [{ path: "components/ui/ActivityRow.tsx" }, { path: "components/comms/CommsActivityFeed.tsx", note: "Updates feed (UpdateLine)" }],
    render: () => (
      <Stage wide>
        <div style={{ width: "100%", maxWidth: 440 }}>
          <ActivityRow first leading={<IconChip tone="info"><TagI size={14} weight="regular" /></IconChip>} main="Price changed from £450,000 to £435,000" secondary="Reduced after survey findings" time="2h ago" />
          <ActivityRow leading={<IconChip tone="coral"><ChatCircleII size={14} weight="regular" /></IconChip>} main="A solicitor replied to our chase" meta={<p className="agent-eyebrow" style={{ margin: "2px 0 0" }}>Shared with client</p>} time="22h ago" />
        </div>
      </Stage>
    ),
  },
  {
    id: "onboarding-hero",
    name: "Onboarding hero (empty page)",
    category: "empty-error",
    status: "implemented",
    keywords: ["onboarding", "hero", "empty", "welcome", "banner", "coral", "gradient", "heroart"],
    summary: "The coral welcome banner that leads an empty account page — a soft coral gradient, an optional HeroArt illustration, a title and a body line. Extracted from the ~15 hand-copied versions across the empty states; the others migrate onto this in a follow-up. Live render of components/ui/OnboardingHero.tsx.",
    sources: [{ path: "components/ui/OnboardingHero.tsx" }, { path: "components/agent/CommsEmptyState.tsx", note: "first consumer" }],
    render: () => (
      <Stage wide>
        <div style={{ width: "100%", maxWidth: 560 }}>
          <OnboardingHero title="Nothing to catch up on yet" body="Updates from across your sales will appear here as they happen." />
        </div>
      </Stage>
    ),
  },
  {
    id: "filter-checkbox",
    name: "Filter checkbox (rail toggle)",
    category: "toggles",
    status: "implemented",
    keywords: ["checkbox", "filter", "rail", "toggle", "tick", "coral", "box", "square", "updates", "comms"],
    summary: "The compact filter-rail toggle — a rounded box that fills coral and springs on check, with the canonical AnimatedTick drawing its stroke in. The whole row is an agent-hover-row. De-dupes the bespoke cf-chk (Updates) tick. Live render of components/ui/FilterCheckbox.tsx. Click to toggle.",
    sources: [{ path: "components/ui/FilterCheckbox.tsx" }, { path: "components/comms/CommsActivityFeed.tsx", note: "first consumer (filter rail)" }],
    exceptions: [{ title: "The Files page tickbox hasn't caught up yet", detail: "The Files workspace filter menu still uses a slightly bigger, gradient-filled tickbox. We've left it as-is until the Files page gets its own tidy-up. This standard one is the smaller, flat version used on Updates.", source: "app/agent/styles/agent-system.css (.fm-cbx)", scope: "specific" }],
    render: () => <Stage width={260}><FilterCheckboxSpec /></Stage>,
  },
  {
    id: "progress-bar",
    name: "Progress bar (linear)",
    category: "progress",
    status: "implemented",
    keywords: ["progress", "bar", "linear", "track", "fill", "coral", "percent", "file", "updates"],
    summary: "The thin linear progress bar — a rounded track with a coral fill that eases to width. The linear sibling of ProgressRing, for inline file progress (the Updates file snapshot). Live render of components/ui/ProgressBar.tsx.",
    sources: [{ path: "components/ui/ProgressBar.tsx" }, { path: "components/comms/CommsActivityFeed.tsx", note: "first consumer (file snapshot)" }],
    render: () => (
      <Stage width={260}>
        <div style={{ display: "flex", flexDirection: "column", gap: 14, width: "100%" }}>
          <div><span style={LBL}>32%</span><ProgressBar percent={32} /></div>
          <div><span style={LBL}>68%</span><ProgressBar percent={68} /></div>
          <div><span style={LBL}>100%</span><ProgressBar percent={100} /></div>
        </div>
      </Stage>
    ),
  },
  {
    id: "count-badge",
    name: "Count badge (filter / tab / bell count)",
    category: "badges",
    status: "implemented",
    keywords: ["count", "badge", "number", "filter", "tab", "bell", "coral", "filled", "solid", "outline", "pill", "updates", "to-do", "nav"],
    summary: "The canonical count / number badge. Two treatments kept side by side pending a merge: outline (default — transparent fill, hairline tone border, tone number; the To-Do tab / nav counts) and solid (coral fill, white number; the Updates filter group count + the notification bell). Tones: accent / muted / danger. Sizes: md (18px) / sm (15px); a soft form fades the border for inactive tabs. Deliberately NOT the tinted Pill. Live render of components/ui/CountBadge.tsx.",
    sources: [{ path: "components/ui/CountBadge.tsx" }, { path: "components/comms/CommsActivityFeed.tsx", note: "solid — filter group count" }, { path: "components/agent/SectionHeader.tsx", note: "outline — section count" }, { path: "components/layout/AgentBell.tsx", note: "solid — bell corner (sm)" }],
    variants: [
      { id: "outline", label: "Outline", note: "Transparent fill, hairline border, tone number — tab / nav counts.", render: () => <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--agent-text-primary)" }}>To-do <CountBadge count={7} /></span> },
      { id: "solid", label: "Solid (filled)", note: "Coral fill, white number — the Updates filter count + the bell.", render: () => <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--agent-text-primary)" }}>Needs attention <CountBadge count={3} solid /></span> },
      { id: "soft", label: "Soft outline", note: "Faded border — inactive tabs.", render: () => <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--agent-text-primary)" }}>Parked <CountBadge count={2} soft /></span> },
    ],
    render: () => (
      <Stage>
        <div style={{ display: "flex", gap: 24, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ textAlign: "center" }}><CountBadge count={7} /><span style={{ display: "block", fontSize: 10, color: "#9a938a", marginTop: 8 }}>outline</span></div>
          <div style={{ textAlign: "center" }}><CountBadge count={3} solid /><span style={{ display: "block", fontSize: 10, color: "#9a938a", marginTop: 8 }}>solid</span></div>
          <div style={{ textAlign: "center" }}><CountBadge count={2} tone="muted" /><span style={{ display: "block", fontSize: 10, color: "#9a938a", marginTop: 8 }}>muted</span></div>
          <div style={{ textAlign: "center" }}><CountBadge count={5} tone="danger" /><span style={{ display: "block", fontSize: 10, color: "#9a938a", marginTop: 8 }}>danger</span></div>
          <div style={{ textAlign: "center" }}><CountBadge count={9} size="sm" solid /><span style={{ display: "block", fontSize: 10, color: "#9a938a", marginTop: 8 }}>sm solid</span></div>
        </div>
      </Stage>
    ),
  },
];

// Interactive glass tab bar demo (button-driven).
function GlassTabsSpec() {
  const [cur, setCur] = useState("history");
  return <GlassTabs ariaLabel="demo" current={cur} onSelect={setCur} tabs={[{ value: "sale", label: "By sale" }, { value: "schedule", label: "Schedule", count: 65 }, { value: "history", label: "History", count: 338 }, { value: "problems", label: "Problems", count: 0 }, { value: "insights", label: "Insights" }]} />;
}
// Mock day buckets for the activity chart specimen.
const AE_CHART_MOCK = Array.from({ length: 14 }).map((_, i) => ({ key: `d${i}`, label: `${i + 8} Nov`, chase: 3 + ((i * 2) % 7), notification: (i % 3) + 1 }));

const AUTOEMAILS_ENTRIES: ComponentEntry[] = [
  {
    id: "status-dot",
    name: "Status dot (dot + label)",
    category: "badges",
    status: "implemented",
    keywords: ["status", "dot", "label", "delivered", "covered", "bounced", "pill", "de-tint", "no fill", "automated emails"],
    summary: "The canonical status indicator — a tone dot + sentence-case label, no fill. Replaces the soft tinted glass status Pills (Delivered / Covered / Chase / Bounced) so status reads from a coloured dot, not a washed background (the 'no faded fills' rule). Tones: success / info / warning / danger / muted. Live render of components/ui/StatusDot.tsx.",
    sources: [{ path: "components/ui/StatusDot.tsx" }, { path: "components/automated-emails/EmailFeedRow.tsx", note: "delivery status" }, { path: "components/automated-emails/FilesView.tsx", note: "coverage status" }],
    render: () => (
      <Stage>
        <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
          <StatusDot tone="success" label="Delivered" />
          <StatusDot tone="info" label="Sent" />
          <StatusDot tone="warning" label="Deferred" />
          <StatusDot tone="danger" label="Bounced" />
          <StatusDot tone="muted" label="Paused" />
        </div>
      </Stage>
    ),
  },
  {
    id: "count-badge-ae",
    name: "Count badge — see Badges",
    category: "badges",
    status: "implemented",
    keywords: ["count", "badge", "tab", "section", "automated emails"],
    summary: "The tab counts and section counts on Automated emails use the canonical CountBadge (outline). See the Count badge entry above.",
    sources: [{ path: "components/ui/CountBadge.tsx" }],
    render: () => <Stage><span style={{ display: "inline-flex", gap: 10 }}><CountBadge count={65} /><CountBadge count={338} /><CountBadge count={0} tone="muted" hideZero={false} /></span></Stage>,
  },
  {
    id: "step-dots",
    name: "Step dots (chase progress)",
    category: "progress",
    status: "implemented",
    keywords: ["step", "dots", "progress", "chase", "coral", "count", "automated emails"],
    summary: "Small step / progress dots — filled coral for completed steps, hollow for the rest; the active step can widen into a coral pill. For a countable number of steps (e.g. 'chase 2 of 2'); for a continuous percentage use ProgressBar / ProgressRing. Live render of components/ui/StepDots.tsx.",
    sources: [{ path: "components/ui/StepDots.tsx" }, { path: "components/automated-emails/BySaleView.tsx", note: "chase progress" }],
    render: () => (
      <Stage>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}><StepDots done={1} total={2} /><span style={{ fontSize: 12, color: "var(--agent-text-muted)" }}>chase 1 of 2</span></span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}><StepDots done={2} total={2} /><span style={{ fontSize: 12, color: "var(--agent-text-muted)" }}>chase 2 of 2</span></span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}><StepDots done={2} total={3} widenActive /><span style={{ fontSize: 12, color: "var(--agent-text-muted)" }}>widen active</span></span>
        </div>
      </Stage>
    ),
  },
  {
    id: "stacked-bar",
    name: "Stacked proportion bar",
    category: "progress",
    status: "implemented",
    keywords: ["stacked", "bar", "proportion", "breakdown", "segments", "chase performance", "email health", "automated emails"],
    summary: "A horizontal stacked proportion bar — a rounded track split into tone segments by percentage, on a nested-surface track. Pairs with LegendItem for the key. For the proportions of a single whole (differs from HeatBand, which encodes one value per cell). Live render of components/ui/StackedBar.tsx.",
    sources: [{ path: "components/ui/StackedBar.tsx" }, { path: "components/automated-emails/ChasePerformanceView.tsx" }, { path: "components/automated-emails/EmailHealthView.tsx" }],
    render: () => (
      <Stage width={420}>
        <div style={{ width: 320, display: "flex", flexDirection: "column", gap: 12 }}>
          <StackedBar segments={[{ pct: 46, color: "var(--agent-success)" }, { pct: 34, color: "var(--agent-info)" }, { pct: 20, color: "var(--agent-text-muted)" }]} />
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
            <LegendItem color="var(--agent-success)" value={156} label="Replied" />
            <LegendItem color="var(--agent-info)" value={115} label="Opened" />
            <LegendItem color="var(--agent-text-muted)" value={67} label="No reply" />
          </div>
        </div>
      </Stage>
    ),
  },
  {
    id: "legend-item",
    name: "Legend item (chart key)",
    category: "progress",
    status: "implemented",
    keywords: ["legend", "key", "swatch", "chart", "donut", "stacked bar", "automated emails"],
    summary: "A chart / legend key — a rounded tone swatch, an optional emphasised value, then a label. One key across donut legends, stacked-bar legends and chart keys (previously three near-identical bespoke spans). Live render of components/ui/LegendItem.tsx.",
    sources: [{ path: "components/ui/LegendItem.tsx" }, { path: "components/automated-emails/AutomationCoveragePanel.tsx" }, { path: "components/automated-emails/EmailActivityChart.tsx" }],
    render: () => (
      <Stage>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          <LegendItem color="var(--agent-coral)" label="Chase" />
          <LegendItem color="var(--agent-info)" label="Notification" />
          <LegendItem color="var(--agent-success)" value={37} label="Fully covered" />
        </div>
      </Stage>
    ),
  },
  {
    id: "delta-indicator",
    name: "Delta indicator (trend)",
    category: "progress",
    status: "implemented",
    keywords: ["delta", "trend", "change", "arrow", "percent", "up", "down", "vs prev", "automated emails"],
    summary: "A delta / trend indicator — an ↑/↓ glyph + percent in success/danger, with a muted 'vs prev' suffix. goodWhenUp flips which direction reads as good (down is good for e.g. bounce rate); zero renders a muted 'No change'. Live render of components/ui/DeltaIndicator.tsx.",
    sources: [{ path: "components/ui/DeltaIndicator.tsx" }, { path: "components/automated-emails/AutomationActivityPanel.tsx" }],
    render: () => (
      <Stage>
        <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
          <DeltaIndicator pct={12} />
          <DeltaIndicator pct={-8} />
          <DeltaIndicator pct={-5} goodWhenUp={false} />
          <DeltaIndicator pct={0} />
        </div>
      </Stage>
    ),
  },
  {
    id: "panel-header",
    name: "Panel / section header",
    category: "navigation",
    status: "implemented",
    keywords: ["panel", "section", "card", "header", "title", "badge", "count", "meta", "automated emails"],
    summary: "The title row at the top of a card / panel — a title, an optional count badge, optional muted sub-text beside it, and an optional right-aligned slot (meta text, a toggle, period pills). Extracted from the automated-emails panels, which each hand-wrote the same h2 and had started to drift. md (15px) for overview panels, sm (13px) for denser group headers. Live render of components/ui/PanelHeader.tsx.",
    sources: [{ path: "components/ui/PanelHeader.tsx" }, { path: "components/automated-emails/NeedsAttentionPanel.tsx" }, { path: "components/automated-emails/BySaleView.tsx" }],
    render: () => (
      <Stage width={420}>
        <div style={{ display: "flex", flexDirection: "column", gap: 16, width: "100%" }}>
          <PanelHeader title="Needs attention" badge={<CountBadge count={3} tone="danger" />} right={<span style={{ fontSize: 12, color: "var(--agent-text-muted)" }}>Across 2 files</span>} />
          <PanelHeader title="Chasing now" size="sm" badge={<CountBadge count={18} tone="accent" hideZero={false} />} right={<span style={{ fontSize: 12, color: "var(--agent-text-muted)" }}>next run Tomorrow</span>} />
        </div>
      </Stage>
    ),
  },
  {
    id: "feed-row-shell",
    name: "Feed row frame",
    category: "rows",
    status: "implemented",
    keywords: ["row", "frame", "shell", "list item", "feed", "border", "glass", "hover", "automated emails"],
    summary: "The bordered strip a list row sits in — hairline border, rounded corners, glass ground, hover lift (agent-email-feed-row). The frame is shared; the row's inner layout stays the consumer's. Renders a button when clickable, else a div; a 'predicted' variant adds the dashed forecast edge. Live render of components/ui/FeedRowShell.tsx.",
    sources: [{ path: "components/ui/FeedRowShell.tsx" }, { path: "components/automated-emails/EmailFeedRow.tsx" }, { path: "components/automated-emails/FilesView.tsx" }],
    render: () => (
      <Stage wide>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%" }}>
          <FeedRowShell padding="10px 12px" className="flex items-center gap-3"><PropertyThumb photoUrl={null} size={36} /><span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary)" }}>16 Deans Furlong, Tring</span><StatusDot tone="success" label="Covered" /></FeedRowShell>
          <FeedRowShell predicted padding="10px 12px" className="flex items-center gap-3"><PropertyThumb photoUrl={null} size={36} /><span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary)" }}>83 Highfield Road (predicted)</span><Pill tone="muted" size="sm" outline>Predicted</Pill></FeedRowShell>
        </div>
      </Stage>
    ),
  },
  {
    id: "glass-tabs",
    name: "Glass tab bar",
    category: "tabs",
    status: "implemented",
    keywords: ["tabs", "glass", "track", "segmented", "count", "chip", "automated emails"],
    summary: "A glass track holding quiet tab chips — the selected chip sits on an elevated surface, the rest hover to a subtle tint, and each count rides as a CountBadge. Link-routed (hrefFor) or button-driven (onSelect). Promoted from the Automated-emails tab row to a shared component. Click to switch. Live render of components/ui/GlassTabs.tsx.",
    sources: [{ path: "components/ui/GlassTabs.tsx" }, { path: "app/agent/automated-emails/AutomatedEmailsListView.tsx" }],
    render: () => <Stage wide><GlassTabsSpec /></Stage>,
  },
  {
    id: "status-pill",
    name: "Status pill (icon + label)",
    category: "badges",
    status: "implemented",
    keywords: ["status", "pill", "icon", "label", "reminders", "sends", "needs you", "outline", "de-tint"],
    summary: "A status tag — a tone border + icon + sentence-case label, no soft fill (de-tinted 2026-11-22). The label collapses to icon-only on narrow screens (full label kept as a tooltip). Shared across Reminders, the file page and Automated emails. Pass glass to opt back into the tinted look. Live render of components/reminders/StatusPill.tsx.",
    sources: [{ path: "components/reminders/StatusPill.tsx" }],
    render: () => (
      <Stage>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <StatusPill tone="warning" icon={<CaretRightI size={11} weight="bold" />} label="Sends Tue 24 Nov" />
          <StatusPill tone="danger" icon={<WarningCircleI size={11} weight="fill" />} label="Needs you" />
        </div>
      </Stage>
    ),
  },
  {
    id: "stacked-bar-chart",
    name: "Stacked bar chart (time series)",
    category: "progress",
    status: "implemented",
    keywords: ["chart", "bar", "stacked", "time series", "recharts", "activity", "automated emails"],
    summary: "The per-day stacked bar chart (chase + notification) — recharts, the repo's charting standard. Muted axes, no gridlines; the hover tooltip routes through the canonical ChartTipPortal so the frosted bubble escapes the GlassCard and reads crisp. Confirmed a deliberate chart (not the horizontal StackedBar). Live render of components/automated-emails/EmailActivityChart.tsx — hover a bar.",
    sources: [{ path: "components/automated-emails/EmailActivityChart.tsx" }, { path: "components/agent/ChartTipPortal.tsx", note: "the tooltip it routes through" }],
    render: () => <Stage wide><div style={{ width: "100%", maxWidth: 460 }}><EmailActivityChart data={AE_CHART_MOCK} /></div></Stage>,
  },
];

/* All reviewed entries. Grows one batch at a time. */
/* ── Compose — the shared message editor (critique #1). The REAL component
   rendered live, in both composer configurations. ─────────────────────────── */
const ME_SIG: Record<"basic" | "logo", string> = {
  basic: `<div style="margin-top:14px;border-top:1px solid #e5e7eb;padding-top:14px;"><div style="font-size:14px;font-weight:700;color:#111827;">Ellis Askey</div><div style="font-size:13px;color:#6b7280;margin-top:2px;">VIA Properties · +44 7508 862929</div></div>`,
  logo: `<div style="margin-top:14px;border-top:1px solid #e5e7eb;padding-top:14px;"><div style="font-size:14px;font-weight:700;color:#111827;">Ellis Askey</div><div style="margin-top:8px;display:inline-block;font-weight:800;letter-spacing:-0.02em;color:#111827;">VIA</div></div>`,
};
const ME_OPTS: SignatureStyleOption[] = [
  { key: "basic", label: "Basic", sub: "Name and details" },
  { key: "logo", label: "Logo", sub: "With the agency logo" },
];
const meSigFor = (s: SigStyle): string => (s === "logo" ? ME_SIG.logo : ME_SIG.basic);
const meSeed = (s: SigStyle): string => `<p><br></p><p data-signoff="1">Kind regards,</p><div data-sig="1">${meSigFor(s)}</div>`;
const meSwap = (html: string, s: SigStyle): string => {
  const i = html.indexOf('<p data-signoff');
  return `${i >= 0 ? html.slice(0, i) : html}<p data-signoff="1">Kind regards,</p><div data-sig="1">${meSigFor(s)}</div>`;
};
const meLen = (html: string): number => {
  if (typeof document === "undefined") return 0;
  const d = document.createElement("div");
  d.innerHTML = html;
  return (d.textContent || "").trim().length;
};

function MessageEditorDemo({ kind = "new-email" }: { kind?: "new-email" | "chase" }) {
  const [style, setStyle] = useState<SigStyle>("basic");
  const [html, setHtml] = useState<string>(() => meSeed("basic"));
  const [attachments, setAttachments] = useState<MessageAttachment[]>([]);
  const [refining, setRefining] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  return (
    <MessageEditor
      valueHtml={html}
      onChangeHtml={setHtml}
      placeholder="Write your message…"
      attachments={attachments}
      onAttachmentsChange={setAttachments}
      charCount={meLen(html)}
      sigStyle={style}
      sigOptions={ME_OPTS}
      onSigStyleChange={(s) => { setStyle(s); setHtml((p) => meSwap(p, s)); }}
      onTemplates={() => setTemplatesOpen((v) => !v)}
      templatesOpen={templatesOpen}
      onRefine={kind === "new-email" ? () => { setRefining(true); setTimeout(() => setRefining(false), 900); } : undefined}
      refining={refining}
      onRegenerate={kind === "chase" ? () => { setRegenerating(true); setTimeout(() => setRegenerating(false), 900); } : undefined}
      regenerating={regenerating}
    />
  );
}

const COMPOSE_ENTRIES: ComponentEntry[] = [
  {
    id: "message-editor",
    name: "Message editor",
    category: "text-inputs",
    status: "implemented",
    keywords: ["rich text", "email", "compose", "composer", "toolbar", "signature", "wysiwyg", "bold", "italic", "chase", "refine", "regenerate", "editor", "writing"],
    summary: "The one rich-text editor both email composers use (the New-email pop-up and the chase drawers). Built from the chase editor, the better of the two (active-state toolbar, plain-text paste, inline link box, placeholder, attachment caps), with the pop-up's in-body editable signature folded in. Templates + mic sit above; the formatting toolbar (bold, italic, lists, link, attach, signature style) sits below, with Refine on the right for the pop-up and a refresh Regenerate top-right on the chase drawer. Type and format below.",
    variants: [
      { id: "new-email", label: "New-email pop-up (Refine)", render: () => <Stage wide><MessageEditorDemo kind="new-email" /></Stage> },
      { id: "chase", label: "Chase drawer (Regenerate)", render: () => <Stage wide><MessageEditorDemo kind="chase" /></Stage> },
    ],
    sources: [
      { path: "components/compose/MessageEditor.tsx", note: "the shared canonical editor" },
      { path: "components/compose/ComposeEmailModal.tsx", note: "New-email pop-up: adopts this editor + its in-body signature" },
      { path: "components/chase/ChaseComposer.tsx", note: "the chase editor this is built from" },
    ],
    exceptions: [
      { title: "The sign-off sits in the message you can edit", detail: "The sign-off and signature are placed right inside the message body, so you can tweak them as you type, and a button can swap the signature style in place. Both the pop-up and the chase editor work this way.", scope: "shared" },
      { title: "Refine on new emails, Regenerate on chases", detail: "The new-email pop-up offers 'Refine', which tidies what you've written in your own voice. The chase editor instead offers 'Regenerate' (a refresh icon on the right) because chases are drafted from a chosen tone. Everything else about the two is the same.", scope: "specific" },
      { title: "Clean paste, live formatting buttons, tidy links", detail: "Anything you paste comes in as plain text, the Bold, Italic and list buttons light up to show what's active, and adding a link uses a small inline box rather than a browser pop-up. These all carried over from the chase editor.", source: "components/chase/ChaseComposer.tsx", scope: "shared" },
      { title: "Each composer keeps its own extras", detail: "Things like To, Cc and Bcc, scheduling and templates (pop-up), and the recipient picker, tone, AI drafting and WhatsApp (chase) stay in each composer around this editor. This entry is only about the shared writing area in the middle.", scope: "shared" },
    ],
    render: () => <Stage wide><MessageEditorDemo kind="new-email" /></Stage>,
  },
];

const TRUST_ITEMS = [
  { label: "Free to self-progress" },
  { label: "No card required" },
  { label: "Secure & private" },
];
const TRUST_ITEMS_PLAIN = [
  { label: "SSL encrypted" },
  { label: "GDPR compliant" },
  { label: "UK data" },
];

const TRUST_ENTRIES: ComponentEntry[] = [
  {
    id: "trust-strip",
    name: "Trust strip",
    category: "badges",
    status: "implemented",
    keywords: ["trust", "reassurance", "ticks", "checks", "free", "secure", "no card", "benefits", "strip", "row", "landing", "ssl", "gdpr", "middot"],
    summary: "A centred row of short reassurance points, in two variants. \"Ticks\": each item carries a small coral tick (the chain-invite landing's \"Free to self-progress ...\" row; items can pass their own icon). \"Plain\": no icons, middot-separated and muted (the login / register / reset footer, \"SSL encrypted · GDPR compliant · UK data\").",
    variants: [
      { id: "ticks", label: "Ticks (claim landing)", render: () => <Stage wide><TrustStrip items={TRUST_ITEMS} /></Stage> },
      { id: "plain", label: "Plain middot (auth footer)", render: () => <Stage wide><TrustStrip items={TRUST_ITEMS_PLAIN} variant="plain" /></Stage> },
    ],
    sources: [
      { path: "components/ui/TrustStrip.tsx", note: "the canonical component (both variants)" },
      { path: "components/claim/ClaimInviteCard.tsx", note: "ticks variant — the chain-invite landing (origin)" },
      { path: "app/login/page.tsx", note: "plain variant — the auth trust footer" },
    ],
    exceptions: [
      { title: "Each point can have its own icon", detail: "The chain-invite landing uses three different icons (a tick, a people icon and a padlock) instead of the same tick on each. Each point can carry its own icon, and falls back to a tick if none is given.", source: "components/claim/ClaimInviteCard.tsx", scope: "specific" },
      { title: "Not switched over yet", detail: "The claim landing and the sign-in pages still build this row their own way. Pointing them at this shared version is a follow-up that's waiting on sign-off, because we don't change live pages without a review.", scope: "shared" },
    ],
    render: () => <Stage wide><TrustStrip items={TRUST_ITEMS} /></Stage>,
  },
];

const CHOICE_ENTRIES: ComponentEntry[] = [
  {
    id: "chip-group",
    name: "Chip group (pills)",
    category: "toggles",
    status: "implemented",
    keywords: ["chip", "pill", "pills", "filter", "select", "options", "single", "multi", "tags", "preferences"],
    summary: "Selectable pill chips — single or multi-select. TSP canonical: a chosen chip is a solid flat primary (coral) with a white tick + white label; the tick grows in and the row re-flows on a spring, neighbours gliding to their new places. Unselected chips hover to a quiet border. Used for the quote flow's contact preferences.",
    variants: [
      { id: "single", label: "Single-select (coral solid)", render: () => <Stage wide><ChipGroupDemo /></Stage> },
    ],
    sources: [
      { path: "components/arc/chip-group/chip-group.tsx", note: "the component (uiarc, MIT)" },
      { path: "components/arc/chip-group/chip-group.module.css", note: "TSP solid-primary selected state" },
      { path: "app/quote/[token]/QuoteFlow.tsx", note: "contact preferences" },
    ],
    exceptions: [
      { title: "The chosen chip fills solid coral", detail: "The library's default is a faint tint on the chosen chip. We make the chosen chip fill solid coral with a white tick and white label instead.", source: "components/arc/chip-group/chip-group.module.css", scope: "shared" },
      { title: "One option always stays picked", detail: "Normally clicking the already-chosen chip would unpick it and leave nothing selected. In the quote flow we don't allow that, so one option is always chosen.", source: "app/quote/[token]/QuoteFlow.tsx", scope: "specific" },
    ],
    render: () => <Stage wide><ChipGroupDemo /></Stage>,
  },
  {
    id: "check-card-group",
    name: "Check-card group",
    category: "toggles",
    status: "implemented",
    keywords: ["checkbox", "card", "multi-select", "tick", "firm", "pick", "radio", "list", "choose", "check"],
    summary: "A multi-select sibling of Radio group: each row is a card that fills solid coral when chosen, with a white tick that draws itself into a circle (the radio's dot, inverted to a tick). An optional leading slot carries a logo/avatar. Rows never resize. Built for the quote flow's firm picker.",
    variants: [
      { id: "firms", label: "Firm picker (multi-select)", render: () => <Stage wide><CheckCardGroupDemo /></Stage> },
    ],
    sources: [
      { path: "components/arc/check-card-group/check-card-group.tsx", note: "the component" },
      { path: "components/arc/radio-group/radio-group.tsx", note: "the single-select sibling it echoes" },
      { path: "app/quote/[token]/QuoteFlow.tsx", note: "the firm picker" },
    ],
    exceptions: [
      { title: "No single sliding highlight here", detail: "The option picker slides one coral highlight because you can only pick one thing. Here you can pick several, so each chosen row fills on its own and its tick draws itself in, with no travelling highlight.", source: "components/arc/radio-group/radio-group.tsx", scope: "shared" },
      { title: "Room for a logo on the left", detail: "Each row can show something on its left. In the quote flow that's the firm's logo, or a letter if there's no logo.", source: "app/quote/[token]/QuoteFlow.tsx", scope: "specific" },
    ],
    render: () => <Stage wide><CheckCardGroupDemo /></Stage>,
  },
  {
    id: "choice-cards",
    name: "Choice cards (icon)",
    category: "toggles",
    status: "implemented",
    keywords: ["choice", "card", "radio", "tenure", "purchase", "icon", "select", "grid", "tick", "sale type"],
    summary: "Elevated icon cards in a grid for a single-select choice (tenure, purchase type). A chosen card is a flat solid coral with a white tick in a corner circle and a white icon + label; unselected cards hover-lift to a coral border. The claim flow's sale-type selectors, shared across confirm / login / signup.",
    variants: [
      { id: "tenure", label: "Tenure (2-up)", render: () => <Stage wide><ChoiceCardsDemo /></Stage> },
    ],
    sources: [
      { path: "components/claim/ClaimSaleTypeFields.tsx", note: "the live component (tenure + purchase)" },
      { path: "app/claim/styles/claim-flow.css", note: ".claim-choice-card (flat solid-coral when selected)" },
    ],
    exceptions: [
      { title: "Chosen card is solid coral, not glossy", detail: "The chosen card is a plain solid coral (it used to be a glossy gradient), with a white circle and coral tick in the corner. The layout and the gentle lift on hover are unchanged.", source: "app/claim/styles/claim-flow.css", scope: "shared" },
      { title: "A deliberate one-off, not the generic card", detail: "There's a general selectable-card style, but this one keeps the claim flow's exact look (icon on top, tick in the corner), so we've kept it as its own pattern rather than forcing it onto the generic one.", source: "components/arc/radio-cards/radio-cards.tsx", scope: "specific" },
    ],
    render: () => <Stage wide><ChoiceCardsDemo /></Stage>,
  },
];

function StarDemo() {
  const [v, setV] = useState<number | null>(4);
  return <StarRating value={v} onChange={setV} size={44} ariaLabel="Example rating" />;
}

const STAR_ENTRIES: ComponentEntry[] = [
  {
    id: "star-rating",
    name: "Star rating",
    category: "toggles",
    status: "implemented",
    keywords: ["star", "stars", "rating", "rate", "review", "feedback", "survey", "score", "five star"],
    summary:
      "A row of pressable stars that fill up to the hovered or selected value. Light surface, coral fill. No hover text label (the count is self-explanatory, and a label that shows / hides reflows the card). Keyboard + screen-reader friendly (a radiogroup of star buttons).",
    sources: [
      { path: "components/ui/StarRating.tsx", note: "the canonical component" },
      { path: "components/feedback/SurveyForm.tsx", note: "the completion-survey rating" },
    ],
    render: () => <Stage><StarDemo /></Stage>,
  },
];

/* ═══ Phase 0 — catalogue-gap previews ═══════════════════════════════════════
   Interactive specimens of shared primitives already built + widely used, but
   not yet catalogued. Each demo mounts the REAL component so it can't drift.
   Status `not-reviewed`; conformance tags them (canonical ≠ approved). */
const coralBtn = { "--foreground": CORAL, "--background": "#ffffff" } as CSSProperties;

function P0SelectDemo() {
  const [v, setV] = useState<string | null>("open");
  return (
    <Stage width={300}>
      <Select label="Sale status" value={v} onChange={setV}
        options={[
          { value: "open", label: "Open" },
          { value: "exchanged", label: "Exchanged" },
          { value: "completed", label: "Completed" },
          { value: "fallen", label: "Fallen through", disabled: true },
        ]} />
    </Stage>
  );
}
function P0DateFieldDemo() {
  const [v, setV] = useState("");
  return <Stage width={280}><DateField value={v} onChange={(e) => setV(e.currentTarget.value)} /></Stage>;
}
function P0SegmentedDemo() {
  const [v, setV] = useState("all");
  return <Stage width={320}><SegmentedSwitch value={v} onChange={setV} ariaLabel="Example"
    options={[{ id: "all", label: "All" }, { id: "mine", label: "Mine" }, { id: "team", label: "Team", count: 4 }]} /></Stage>;
}
function P0PriceFieldDemo() {
  const [v, setV] = useState<number | null>(32500000);
  return <Stage width={300}><PriceField label="Sale price" value={v} onChange={setV} accent /></Stage>;
}
function P0PriceInputDemo() {
  const [v, setV] = useState<number | null>(45000);
  return <Stage width={240}><PriceInput value={v} onChange={setV} /></Stage>;
}
function P0ModalDemo() {
  const [open, setOpen] = useState(false);
  return (
    <Stage width={240}>
      <Button variant="primary" size="sm" style={coralBtn} onClick={() => setOpen(true)}>Open modal</Button>
      <Modal open={open} onClose={() => setOpen(false)} ariaLabel="Example modal" size="sm">
        <ModalHeader><h3 style={{ margin: 0, fontSize: 16, fontWeight: 650, color: "#17171e" }}>Example modal</h3></ModalHeader>
        <ModalBody><p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55, color: "#4b5563" }}>A centred card over a dimmed backdrop. It portals into the page body and follows the app&rsquo;s dark state. Press Escape or click the backdrop to close.</p></ModalBody>
        <ModalFooter>
          <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="primary" size="sm" style={coralBtn} onClick={() => setOpen(false)}>Confirm</Button>
        </ModalFooter>
      </Modal>
    </Stage>
  );
}
function P0DrawerDemo() {
  const [open, setOpen] = useState(false);
  return (
    <Stage width={240}>
      <Button variant="primary" size="sm" style={coralBtn} onClick={() => setOpen(true)}>Open drawer</Button>
      <Drawer open={open} onClose={() => setOpen(false)} ariaLabel="Example drawer" size="sm">
        <DrawerHeader><h3 style={{ margin: 0, fontSize: 16, fontWeight: 650, color: "#17171e" }}>Example drawer</h3></DrawerHeader>
        <DrawerBody><p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55, color: "#4b5563" }}>A right-anchored panel that slides in over a dimmed backdrop, with a glass sticky footer. Press Escape or click the backdrop to close.</p></DrawerBody>
        <DrawerFooter>
          <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="primary" size="sm" style={coralBtn} onClick={() => setOpen(false)}>Done</Button>
        </DrawerFooter>
      </Drawer>
    </Stage>
  );
}
function P0PopoverDemo() {
  return (
    <Stage width={240}>
      <Popover trigger={<Button variant="secondary" size="sm">Open menu</Button>}>
        <PopoverMenuItem icon={<PencilSimple size={15} />} onClick={() => {}}>Edit</PopoverMenuItem>
        <PopoverMenuItem icon={<ArrowsClockwise size={15} />} onClick={() => {}}>Reassign</PopoverMenuItem>
        <PopoverDivider />
        <PopoverMenuItem icon={<Trash size={15} />} tone="danger" onClick={() => {}}>Remove</PopoverMenuItem>
      </Popover>
    </Stage>
  );
}
function P0TooltipDemo() {
  return (
    <Stage width={240}>
      <Tooltip content="This explains the control">
        <span style={{ fontSize: 13.5, color: "#4b5563", borderBottom: "1px dotted #9ca3af", cursor: "help" }}>Hover me</span>
      </Tooltip>
    </Stage>
  );
}

const PRIMITIVES_ENTRIES: ComponentEntry[] = [
  {
    id: "p0-select",
    name: "Select / dropdown",
    category: "selects",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The dominant picker — a 48px trigger opening an AnchoredPanel menu (ui-pop-pick rows), with an optional “+ add” foot row, a coral accent variant, and configurable height/radius to sit level with a native agent-input. ~217 consumers; no real competitor.",
    keywords: ["select", "dropdown", "picker", "menu", "combobox", "options", "AnchoredPanel"],
    sources: [{ path: "components/ui/Select.tsx", note: "~217 consumers across file/settings/filters" }],
    variants: [{ id: "accent", label: "accent (coral)" }, { id: "heights", label: "48 / 40px" }, { id: "addAction", label: "+ add foot row" }],
    render: () => <P0SelectDemo />,
  },
  {
    id: "p0-datefield",
    name: "Date field",
    category: "datetime",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The date / time control — a native date input styled to the form system with a “Choose a date” empty overlay. ~49 consumers. First entry in the (previously empty) date & time category.",
    keywords: ["date", "datepicker", "calendar", "time", "deadline", "when"],
    sources: [{ path: "components/ui/DateField.tsx", note: "~49 consumers" }],
    render: () => <P0DateFieldDemo />,
  },
  {
    id: "p0-modal",
    name: "Modal (ui/Modal primitive)",
    category: "modals",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The shared modal primitive — portal + dimmed backdrop + 2px coral top-accent, with Header/Body/Footer slots, sizes sm–xl, solid/glass surface, glass sticky footer, backdrop-dismiss + Escape + X controls, dark-aware. Distinct from the already-catalogued welcome-modal REPRESENTATION: this is the literal reusable component. ~16 direct importers; ~28 bespoke createPortal overlays still bypass it (a Phase-5 comparison).",
    keywords: ["modal", "dialog", "overlay", "backdrop", "portal", "confirm", "popup"],
    sources: [{ path: "components/ui/Modal.tsx", note: "the shared primitive (ModalHeader/Body/Footer)" }],
    exceptions: [{ title: "Added after the first batch was signed off", detail: "This reusable modal was built after the sign-in screens were catalogued, so it wasn't captured then. The earlier 'Modal / dialog' entry shows the welcome modal, which deliberately doesn't use this reusable one because of a styling clash in that spot. This entry is the reusable modal itself.", source: "components/ui/Modal.tsx", scope: "shared" }],
    render: () => <P0ModalDemo />,
  },
  {
    id: "p0-drawer",
    name: "Drawer (ui/Drawer primitive)",
    category: "drawers",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The shared right-anchored drawer primitive — slide-in panel over a dimmed backdrop, Header/Body/Footer slots, sizes, glass sticky footer, stacked-drawer accent suppression (isTopmost), backdrop-dismiss + Escape + X, dark-aware. First entry in the (previously empty) drawers category. Several domain drawers predate it (Phase-5 comparison).",
    keywords: ["drawer", "panel", "sheet", "side panel", "slide in", "overlay", "off-canvas"],
    sources: [{ path: "components/ui/Drawer.tsx", note: "the shared primitive (DrawerHeader/Body/Footer)" }],
    render: () => <P0DrawerDemo />,
  },
  {
    id: "p0-popover",
    name: "Popover / anchored menu",
    category: "drawers",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The shared floating-layer base — a trigger that opens an anchored panel (menu or popover preset) with outside-click + Escape dismiss and a dropdown/scale entrance. PopoverMenuItem (icon + label + danger tone) + PopoverDivider compose the menus; AnchoredPanel is the controlled sibling that Select, pickers and row menus sit on.",
    keywords: ["popover", "menu", "dropdown menu", "anchored", "floating", "overflow", "kebab", "context menu"],
    sources: [{ path: "components/ui/Popover.tsx", note: "Popover / PopoverMenuItem / AnchoredPanel / Tooltip" }],
    render: () => <P0PopoverDemo />,
  },
  {
    id: "p0-tooltip",
    name: "Tooltip",
    category: "tooltips",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The hover/focus tooltip from the Popover module — a small anchored tip on a trigger. Currently the one entry in the tooltips category alongside the shell's; catalogued here as the shared primitive.",
    keywords: ["tooltip", "hint", "hover", "help", "popover", "explain"],
    sources: [{ path: "components/ui/Popover.tsx", note: "Tooltip export" }],
    render: () => <P0TooltipDemo />,
  },
  {
    id: "p0-segmented-switch",
    name: "Segmented switch (ui/SegmentedSwitch)",
    category: "tabs",
    status: "not-reviewed",
    conformance: "unknown",
    summary: "A measured sliding-coral-pill segmented control (generic <T>, optional per-option count, sm size, disabled). ~13 consumers. Conformance flagged: this COMPETES with arc segmented-control (catalogued as the shell view toggle, ~17 consumers) — which is canonical for segmented controls is a Phase-5 comparison, not decided here.",
    keywords: ["segmented", "switch", "toggle", "tabs", "pill", "all mine", "filter"],
    sources: [
      { path: "components/ui/SegmentedSwitch.tsx", note: "~13 consumers" },
      { path: "components/arc/segmented-control/", note: "PARALLEL implementation (~17 consumers) — compare in Phase 5" },
    ],
    render: () => <P0SegmentedDemo />,
  },
  {
    id: "p0-numbered-timeline",
    name: "Numbered timeline",
    category: "progress",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "Coral numbered circles joined by connectors with per-step content — the provider-setup / welcome-call steps. Promoted to a shared primitive 2026-11-24; ~2 consumers so far.",
    keywords: ["timeline", "steps", "numbered", "1 2 3", "guide", "setup", "ordered list"],
    sources: [{ path: "components/ui/NumberedTimeline.tsx", note: "shared; connectors via TimelineConnector" }],
    render: () => (
      <Stage width={340}>
        <NumberedTimeline items={[
          <span key="1" style={{ fontSize: 13, color: "#374151" }}>Turn on <b>2-step verification</b></span>,
          <span key="2" style={{ fontSize: 13, color: "#374151" }}>Create an <b>app password</b></span>,
          <span key="3" style={{ fontSize: 13, color: "#374151" }}>Paste it below</span>,
        ]} />
      </Stage>
    ),
  },
  {
    id: "p0-price-field",
    name: "Price field (£)",
    category: "text-inputs",
    status: "not-reviewed",
    conformance: "unknown",
    summary: "A £ amount field storing pence, with a form (54px) and hero (76px) size, an accent (coral) variant and a bare inline variant. ~10 consumers. Conformance flagged: there are TWO parallel £ inputs (PriceField + PriceInput) — the canonical call is a Phase-5 comparison.",
    keywords: ["price", "money", "£", "pounds", "amount", "currency", "fee", "sale price"],
    sources: [
      { path: "components/ui/PriceField.tsx", note: "~10 consumers" },
      { path: "components/ui/PriceInput.tsx", note: "PARALLEL £ input (~14 consumers) — see the sibling entry" },
    ],
    render: () => <P0PriceFieldDemo />,
  },
  {
    id: "p0-price-input",
    name: "Price input (£, admin/referral)",
    category: "text-inputs",
    status: "not-reviewed",
    conformance: "unknown",
    summary: "The second £ input — pence-stored, sm/md size, admin/referral variants, with a comma-formatted placeholder. ~14 consumers. Sits beside PriceField as a parallel implementation (Phase-5 comparison).",
    keywords: ["price", "money", "£", "amount", "admin", "referral", "input"],
    sources: [
      { path: "components/ui/PriceInput.tsx", note: "~14 consumers" },
      { path: "components/ui/PriceField.tsx", note: "PARALLEL £ input (~10 consumers) — see the sibling entry" },
    ],
    render: () => <P0PriceInputDemo />,
  },
  {
    id: "p0-avatar",
    name: "Avatar (identity)",
    category: "identity",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The shared avatar system (AvatarBase) — a side-tinted circle (seller blue / buyer green / staff coral / solicitor-broker grey) with branded person/idcard/pound art, a photo mode with retry+shimmer, and overlapping stacks. ContactAvatar (by contact role), UserAvatar (internal), ActorAvatar (by activity actor). The ~40 hand-rolled initials circles across the app are the reimplementations to compare in Phase 5.",
    keywords: ["avatar", "identity", "initials", "person", "contact", "user", "photo", "monogram", "pill"],
    sources: [{ path: "components/ui/Avatar.tsx", note: "ContactAvatar / UserAvatar / ActorAvatar / AvatarStack / AvatarBase" }],
    exceptions: [{ title: "First item in a brand-new grouping", detail: "There was no home for profile pictures and avatars, so we added a new 'identity' grouping for them. Let us know if you'd rather they lived somewhere else.", scope: "shared" }],
    variants: [
      { id: "actor", label: "ActorAvatar (role tints)", render: () => (
        <Stage width={280}><div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <ActorAvatar name="Sam Seller" role="seller" size={34} />
          <ActorAvatar name="Bella Buyer" role="buyer" size={34} />
          <ActorAvatar name="Sol Icitor" role="solicitor" size={34} />
          <ActorAvatar name="Pat Progressor" role="progressor" size={34} />
          <ActorAvatar name="Alex Agent" role="agent" size={34} />
        </div></Stage>
      ) },
      { id: "contact", label: "ContactAvatar", render: () => (
        <Stage width={280}><div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <ContactAvatar contact={{ name: "Jane Vendor", roleType: "vendor" }} size={34} />
          <ContactAvatar contact={{ name: "Paul Purchaser", roleType: "purchaser" }} size={34} />
          <ContactAvatar contact={{ name: "Sol Icitor", roleType: "solicitor" }} size={34} />
        </div></Stage>
      ) },
      { id: "user", label: "UserAvatar", render: () => (
        <Stage width={200}><UserAvatar user={{ name: "Ellis Askey" }} size={34} /></Stage>
      ) },
      { id: "stack", label: "AvatarStack", render: () => (
        <Stage width={200}><AvatarStack people={[{ name: "Jane Vendor", roleType: "vendor" }, { name: "Paul Purchaser", roleType: "purchaser" }]} size={28} /></Stage>
      ) },
    ],
    render: () => (
      <Stage width={280}><div style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <ActorAvatar name="Sam Seller" role="seller" size={34} />
        <ActorAvatar name="Bella Buyer" role="buyer" size={34} />
        <ActorAvatar name="Sol Icitor" role="solicitor" size={34} />
        <ActorAvatar name="Pat Progressor" role="progressor" size={34} />
      </div></Stage>
    ),
  },
];

/* ═══ Phase 1 — file-detail surface (first batch) ════════════════════════════
   Live where the component mounts cleanly (AgentBanner, GlassCard); faithful
   REPRESENTATIONS (exact markup + values from source) where it needs session/
   DB/context. All `not-reviewed`; representations flagged pending Ellis's visual
   verification. The ~100-impl file-detail surface is tracked in AUDIT_MANIFEST. */
const BANNER_KINDS = [
  { id: "info", label: "info", icon: <BellRinging size={18} weight="regular" />, title: "Memorandum of sale issued", body: "Both solicitors have been notified." },
  { id: "warning", label: "warning", icon: <WarningCircle size={18} weight="regular" />, title: "Chain setup didn't finish", body: "Some links couldn't be created." },
  { id: "danger", label: "danger", icon: <WarnOctI size={18} weight="regular" />, title: "Exchange date has passed", body: "Set a new date to keep the file moving." },
  { id: "success", label: "success", icon: <CheckCircleI size={18} weight="regular" />, title: "Ready to exchange", body: "Both sides have confirmed." },
  { id: "coral", label: "coral", icon: <House size={18} weight="regular" />, title: "TSP is handling this sale", body: "Your progressor is on it." },
] as const;

function MsgBubbleStaff() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%" }}>
      <div style={{ alignSelf: "flex-start", maxWidth: "80%", background: "var(--agent-surface-elevated,#fff)", border: "1px solid rgba(20,16,10,0.08)", borderRadius: "4px 14px 14px 14px", padding: "8px 11px" }}>
        <span style={{ display: "block", fontSize: 11, fontWeight: 700, color: CORAL, marginBottom: 2 }}>Jane Vendor</span>
        <span style={{ fontSize: 13.5, color: "#2d1810" }}>Has the survey been booked?</span>
      </div>
      <div style={{ alignSelf: "flex-end", maxWidth: "80%", background: CORAL, color: "#fff", borderRadius: "14px 4px 14px 14px", padding: "8px 11px", fontSize: 13.5 }}>Yes, it's in for Thursday.</div>
    </div>
  );
}
function MsgBubbleWhatsAppCloud() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%" }}>
      <div style={{ alignSelf: "flex-start", maxWidth: "80%", background: "var(--agent-surface-elevated,#fff)", border: "1px solid rgba(20,16,10,0.08)", borderRadius: 12, padding: "8px 11px" }}>
        <span style={{ display: "block", fontSize: 11, fontWeight: 700, color: CORAL, marginBottom: 2 }}>+44 7700 900123</span>
        <span style={{ fontSize: 13.5, color: "#2d1810" }}>Just sent the ID over 👍</span>
      </div>
      <div style={{ alignSelf: "flex-end", maxWidth: "80%", background: "rgba(255,107,74,0.14)", borderRadius: 12, padding: "8px 11px", fontSize: 13.5, color: "#2d1810" }}>
        Great, thank you! <span style={{ marginLeft: 6, fontSize: 11, color: "#2563eb" }} title="Read">✓✓</span>
      </div>
    </div>
  );
}
function MsgBubbleWhatsAppLegacy() {
  return (
    <div style={{ background: "#efeae2", borderRadius: 10, padding: 12, width: "100%", display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ alignSelf: "flex-start", maxWidth: "80%", background: "#fff", borderRadius: 7, padding: "6px 9px" }}>
        <span style={{ display: "block", fontSize: 11, fontWeight: 700, color: "#1f7aec" }}>Paul Purchaser</span>
        <span style={{ fontSize: 13, color: "#111b21" }}>Can we complete on the 14th?</span>
      </div>
      <div style={{ alignSelf: "flex-end", maxWidth: "80%", background: "#d9fdd3", borderRadius: 7, padding: "6px 9px", fontSize: 13, color: "#111b21" }}>Checking with the solicitor now.</div>
    </div>
  );
}

function JourneyStrip() {
  // MilestoneTimelineStrip stage nodes (representation): glossy gradient discs +
  // connectors. complete emerald linear-gradient(180deg,#10b981,#059669) + tick;
  // in_progress coral; up_next/pending light ring; connector solid emerald / dashed.
  const stages = [
    { s: "done", n: 1 }, { s: "done", n: 2 }, { s: "cur", n: 3 }, { s: "next", n: 4 }, { s: "pend", n: 5 }, { s: "pend", n: 6 },
  ];
  return (
    <div style={{ display: "flex", alignItems: "center" }}>
      {stages.map((st, i) => (
        <div key={i} style={{ display: "flex", alignItems: "center" }}>
          <span style={{
            width: 32, height: 32, borderRadius: "50%", display: "grid", placeItems: "center", fontSize: 12, fontWeight: 700,
            ...(st.s === "done" ? { background: "linear-gradient(180deg,#10b981,#059669)", color: "#fff", boxShadow: "0 2px 6px rgba(16,185,129,0.3)" }
              : st.s === "cur" ? { background: "linear-gradient(180deg,#FF8A65,#E2452A)", color: "#fff" }
              : { background: "var(--agent-surface-elevated,#fff)", color: "var(--agent-text-muted,#9a8a7f)", border: "1.5px solid rgba(20,16,10,0.14)" }),
          }}>{st.s === "done" ? "✓" : st.n}</span>
          {i < stages.length - 1 && <span style={{ width: 26, height: 2, background: st.s === "done" ? "#10b981" : "transparent", borderTop: st.s === "done" ? "none" : "2px dashed rgba(20,16,10,0.18)" }} />}
        </div>
      ))}
    </div>
  );
}
function JourneyStageBar() {
  // StageBar (representation): segmented bar + "N of 6" + stage name.
  return (
    <div style={{ width: 240 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, color: "var(--agent-text-muted,#9a8a7f)", marginBottom: 5 }}><span>Stage 3 of 6</span><span style={{ color: "var(--agent-text-secondary,#5a3a28)", fontWeight: 600 }}>Enquiries</span></div>
      <div style={{ display: "flex", gap: 3 }}>{[0, 1, 2, 3, 4, 5].map((i) => <span key={i} style={{ flex: 1, height: 6, borderRadius: 3, background: i < 2 ? "#2f9e6b" : i === 2 ? CORAL : "rgba(20,16,10,0.10)" }} />)}</div>
    </div>
  );
}
function JourneyChainTicks() {
  // ChainStepTicks (representation): 9-step circle track, coral-gradient done.
  return (
    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
      {Array.from({ length: 9 }).map((_, i) => (
        <span key={i} style={{ width: 20, height: 20, borderRadius: "50%", display: "grid", placeItems: "center", fontSize: 9, fontWeight: 700, ...(i < 4 ? { background: "linear-gradient(180deg,#FF8A65,#E2452A)", color: "#fff", boxShadow: "0 1px 4px rgba(226,69,42,0.3)" } : { border: "1.5px solid rgba(20,16,10,0.16)", color: "var(--agent-text-muted,#9a8a7f)" }), ...(i === 8 ? { outline: "2px solid rgba(255,107,74,0.3)", outlineOffset: 1 } : {}) }}>{i + 1}</span>
      ))}
    </div>
  );
}

function JourneyCelebration() {
  // ExchangeCelebration 4-node stepper (representation): TickDisc coral→red
  // radial for done, dashed future connector, Key glyph for the future node.
  const nodes = [{ l: "MOS", done: true }, { l: "Legals", done: true }, { l: "Exchanged", done: true, cur: true }, { l: "Completion", done: false }];
  return (
    <div style={{ display: "flex", alignItems: "flex-start" }}>
      {nodes.map((n, i) => (
        <div key={i} style={{ display: "flex", alignItems: "flex-start" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, width: 62 }}>
            <span style={{ width: 30, height: 30, borderRadius: "50%", display: "grid", placeItems: "center", fontSize: 13, color: "#fff", ...(n.done ? { background: "radial-gradient(circle at 35% 30%, #FF8A65, #E2452A)" } : { background: "transparent", border: "2px dashed rgba(20,16,10,0.22)" }) }}>{n.done ? "✓" : "🔑"}</span>
            <span style={{ fontSize: 10.5, fontWeight: 600, color: n.cur ? "var(--agent-text-primary,#2d1810)" : "var(--agent-text-muted,#9a8a7f)", textAlign: "center" }}>{n.l}</span>
          </div>
          {i < nodes.length - 1 && <span style={{ width: 22, height: 2, marginTop: 14, background: nodes[i + 1].done ? "#E2452A" : "transparent", borderTop: nodes[i + 1].done ? "none" : "2px dashed rgba(20,16,10,0.22)" }} />}
        </div>
      ))}
    </div>
  );
}
function JourneyChainMiniMap() {
  // ChainMiniMap (representation): SVG spine + one branch, numbered nodes with
  // invite-state colours (green claimed, coral "you", amber invited, grey unclaimed).
  const nodes = [{ x: 20, y: 42, c: "#2f9e6b", n: 1 }, { x: 78, y: 42, c: "#FF6B4A", n: 2 }, { x: 136, y: 42, c: "#C97D1A", n: 3 }, { x: 194, y: 42, c: "rgba(20,16,10,0.28)", n: 4 }, { x: 136, y: 14, c: "rgba(20,16,10,0.28)", n: 5 }];
  return (
    <svg width={226} height={62} role="img" aria-label="Chain mini-map">
      <line x1={20} y1={42} x2={194} y2={42} stroke="rgba(20,16,10,0.18)" strokeWidth={2} />
      <line x1={136} y1={42} x2={136} y2={18} stroke="rgba(20,16,10,0.18)" strokeWidth={2} strokeDasharray="3 3" />
      {nodes.map((nd, i) => (
        <g key={i}>
          <circle cx={nd.x} cy={nd.y} r={11} fill={nd.c} />
          <text x={nd.x} y={nd.y + 3.5} fontSize={10} fontWeight={700} fill="#fff" textAnchor="middle">{nd.n}</text>
        </g>
      ))}
    </svg>
  );
}
// All 30 built-in glass variants (v00–v29). v01 is the hidden "Solid baseline"
// (shown here for completeness). Beyond these, `lens` (LiquidLens) and DB-defined
// `cs-…` custom styles also exist — noted in the entry, not grid-rendered.
const GLASS_VARIANT_IDS: GlassVariantId[] = ["v00", "v01", "v02", "v03", "v04", "v05", "v06", "v07", "v08", "v09", "v10", "v11", "v12", "v13", "v14", "v15", "v16", "v17", "v18", "v19", "v20", "v21", "v22", "v23", "v24", "v25", "v26", "v27", "v28", "v29"];
function GlassVariantsDemo() {
  const noteBox: CSSProperties = { fontSize: 11.5, lineHeight: 1.55, color: "var(--agent-text-muted,#9a8a7f)", background: "rgba(23,23,30,0.03)", border: "1px dashed rgba(23,23,30,0.16)", borderRadius: 10, padding: "10px 12px" };
  return (
    <div style={{ display: "grid", gap: 14, width: "100%" }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(116px, 1fr))", gap: 10, width: "100%" }}>
        {GLASS_VARIANT_IDS.map((v) => (
          <GlassCard key={v} glassId={`ds-glass-${v}`} label={`Glass variant ${v}`} defaultVariant={v} style={{ borderRadius: 12, padding: 12, minHeight: 54, display: "flex", alignItems: "flex-end" }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: "var(--agent-text-muted,#9a8a7f)" }}>{v}</span>
          </GlassCard>
        ))}
      </div>
      {/* The two non-grid-renderable pick values — documented limitations (Ellis
          asked these be accounted for explicitly). */}
      <div style={noteBox}>
        <b style={{ color: "var(--agent-text-primary,#2d1810)" }}>Two further pick values are not grid-rendered here (documented limitation):</b>
        <div style={{ marginTop: 6 }}>
          <b>• <code>lens</code> (Slab lens)</b> — a live SVG-displacement optical material rendered by <code>LiquidLens</code>, <b>not a CSS class</b> (<code>useGlassTag</code> returns <code>lens: true</code> instead of a class, so <code>GlassCard</code>&apos;s <code>classFor</code> path doesn&apos;t style it). It is a protected forward-design foundation and is inspectable in its own right at the Liquid Glass showroom (<code>/dev/design-system</code>) and <code>/dev/updates-glass</code>; not duplicated into this grid to avoid a heavy per-element SVG filter on 30+ tiles.
        </div>
        <div style={{ marginTop: 6 }}>
          <b>• <code>cs-…</code> (custom styles)</b> — Design-Lab recipes stored in the DB; the CSS rule (<code>.glass-cs-…</code>) is injected at runtime from that stored payload, so a <code>cs-…</code> pick has <b>no static styling in /dev</b> (the class exists but no rule). The identical wrapper mechanism (a pick value is a <code>vNN</code> variant OR a <code>cs-…</code> id → <code>classFor</code> builds the class on <code>data-glass-variant</code>) is what the 30 variants above demonstrate.
        </div>
      </div>
    </div>
  );
}

const svcInhouse: CSSProperties = { display: "inline-flex", alignItems: "center", fontSize: 12, fontWeight: 600, padding: "4px 11px", borderRadius: 999, border: `1px solid ${CORAL}`, color: CORAL, background: "transparent" };
const svcSolid: CSSProperties = { display: "inline-flex", alignItems: "center", fontSize: 12, fontWeight: 600, padding: "4px 11px", borderRadius: 999, color: "#fff", background: CORAL };

const FILE1_ENTRIES: ComponentEntry[] = [
  {
    id: "f1-agent-banner",
    name: "AgentBanner (file banner family)",
    category: "notifications",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The shared frosted banner — backdrop-filter blur(24px) saturate(180%), radius 18, role=alert for danger/warning, 5 kinds (info/warning/danger/success/coral), agent-reveal-in mount, 4 action placements + dismiss X. The file-detail shell's whole alert stack routes through it: ChainSetupFailed, ExchangeDayReady, FileHealth, OnHold, Relist, ReviseExchange, ExchangeStageBanner, OutsourcedBanner.",
    keywords: ["banner", "alert", "notice", "frosted", "warning", "on hold", "relist", "exchange", "coral"],
    sources: [
      { path: "components/ui/AgentBanner.tsx", note: "the shared primitive (Banner alias)" },
      { path: "components/transaction/OnHoldBanner.tsx", note: "on-hold (opens Withdraw/Relist modals)" },
      { path: "components/transaction/RelistBanner.tsx", note: "relist" },
      { path: "components/transaction/ReviseExchangeBanner.tsx", note: "revise exchange date" },
      { path: "components/transaction/FileHealthBanner.tsx", note: "overdue/behind, localStorage dismissal" },
      { path: "components/transaction/ChainSetupFailedBanner.tsx", note: "chain setup failed" },
      { path: "components/transaction/ExchangeDayReadyBanner.tsx", note: "exchange day" },
      { path: "components/milestones/ExchangeStageBanner.tsx", note: "ready/exchanged/completed (success)" },
    ],
    exceptions: [{ title: "A few similar banners built separately", detail: "The 'remind me later' prompt and the internal god-mode and view-as banners look like these but are built their own way, so they're worth comparing against the standard banner.", scope: "specific" }],
    variants: BANNER_KINDS.map((k) => ({ id: k.id, label: k.label, render: () => <Stage width={420} wide><AgentBanner kind={k.id as "info" | "warning" | "danger" | "success" | "coral"} icon={k.icon} title={k.title} body={k.body} /></Stage> })),
    render: () => <Stage width={420} wide><AgentBanner kind="warning" icon={<WarningCircle size={18} weight="regular" />} title="Chain setup didn't finish" body="Some links couldn't be created." action={{ label: "Review →", onClick: () => {} }} /></Stage>,
  },
  {
    id: "f1-glass-card",
    name: "GlassCard (surface)",
    category: "cards",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The sanctioned glass surface — a variant wrapper (classFor) whose actual look is a DB-driven \"Design Lab\" pick per glassId, falling back to the component's defaultVariant. ~99 component uses; the file-detail hero, milestone strip, checkpoints, next-action, file-setup, documents, reminders cards all mount through it. ALL 30 built-in variants (v00–v29, incl. the hidden v01 solid baseline) are rendered below so a DB-picked card can be inspected at any configuration; beyond these, `lens` (LiquidLens) + DB-defined `cs-…` custom styles also exist. Competes with 119 raw .glass-card + ~239 .agent-glass* class usages (a Phase-5 comparison).",
    keywords: ["glass", "card", "surface", "frosted", "panel", "container", "design lab", "variant"],
    sources: [
      { path: "components/glass/GlassCard.tsx", note: "the component (~99 uses)" },
      { path: "lib/glass/variants.ts", note: "the 29-variant catalogue (GLASS_FAMILIES)" },
      { path: "app/styles/glass.css", note: "raw .glass-card class (~119 uses) — parallel" },
      { path: "app/agent/styles/agent-system.css", note: ".agent-glass* classes (~239) — parallel" },
    ],
    render: () => <Stage wide pad={16}><GlassVariantsDemo /></Stage>,
  },
  {
    id: "f1-document-row",
    name: "Document row + file-type icon",
    category: "uploads",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The Documents-tab file row — an EMOJI file-type icon (📄 PDF / 🖼️ image / 📎 other), doc-type headline, a meta line (filename · size · date · \"Uploaded by {name} ({role})\" · source), and a Download link (new tab) or \"Unavailable\". First entry in the previously-empty uploads category. (Representation — the live row is glass-tagged + data-driven.)",
    keywords: ["document", "file", "upload", "pdf", "download", "attachment", "row"],
    sources: [{ path: "components/transaction/DocumentsSection.tsx", note: "DocumentsList row; fileIcon emoji" }, { path: "components/transaction/DocumentsPanel.tsx", note: "the tab shell + empty state" }],
    render: () => (
      <Stage width={380} wide>
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 12px", border: "1px solid rgba(20,16,10,0.08)", borderRadius: 12, background: "var(--agent-surface-elevated,#fff)" }}>
          <span style={{ fontSize: 24 }}>📄</span>
          <div style={{ minWidth: 0, flex: 1 }}>
            <p style={{ margin: 0, fontSize: 13.5, fontWeight: 600, color: "var(--agent-text-primary,#2d1810)" }}>Memorandum of sale</p>
            <p style={{ margin: "2px 0 0", fontSize: 11.5, color: "var(--agent-text-muted,#9a8a7f)" }}>mos-14-elm-road.pdf · 2.4 MB · 12 Nov · Uploaded by Jane (vendor)</p>
          </div>
          <a href="#" onClick={(e) => e.preventDefault()} style={{ fontSize: 12.5, fontWeight: 600, color: CORAL, textDecoration: "none" }}>Download</a>
        </div>
      </Stage>
    ),
  },
  {
    id: "f1-document-upload",
    name: "Document upload (file input + modal)",
    category: "uploads",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The \"Add a document\" flow — a createPortal modal (z-80) with a Category select, a dependent Document-type select, a native file input (accept .pdf,.jpg,.jpeg,.png,.doc,.docx, ≤25 MB), helper text, and Cancel/Upload. Direct-to-storage upload. Note: uses hardcoded light hex (#fff, #0f172a), NOT agent tokens — not dark-aware (flagged as a deviation). The native file input is the uploads category's core control. (Representation.)",
    keywords: ["upload", "file input", "document", "attach", "add document", "modal", "dropzone"],
    sources: [{ path: "components/transaction/AgentDocumentUpload.tsx", note: "createPortal modal; uploadDocumentDirect" }],
    exceptions: [{ title: "Fixed light colours, no dark mode", detail: "This upload box has its light colours hard-wired in, so it won't switch to dark mode like the rest of the app. We've flagged it as something to revisit.", source: "components/transaction/AgentDocumentUpload.tsx", scope: "specific" }],
    render: () => (
      <Stage width={340}>
        <p style={{ margin: "0 0 10px", fontSize: 14, fontWeight: 650, color: "var(--agent-text-primary,#2d1810)" }}>Add a document</p>
        <label style={{ display: "block", fontSize: 11, color: "var(--agent-text-muted,#9a8a7f)", marginBottom: 4 }}>Category</label>
        <select style={{ width: "100%", padding: "8px 10px", fontSize: 13, border: "1px solid rgba(20,16,10,0.16)", borderRadius: 8, marginBottom: 10 }}><option>Legal</option><option>Survey</option><option>ID &amp; AML</option></select>
        <input type="file" style={{ width: "100%", fontSize: 12.5, marginBottom: 6 }} />
        <p style={{ margin: "0 0 12px", fontSize: 11, color: "var(--agent-text-muted,#9a8a7f)" }}>PDF, image or Word document, up to 25 MB.</p>
        <div style={{ display: "flex", gap: 8 }}>
          <Button variant="ghost" size="sm">Cancel</Button>
          <Button variant="primary" size="sm" style={coralBtn}>Upload</Button>
        </div>
      </Stage>
    ),
  },
  {
    id: "f1-message-bubbles",
    name: "Chat message bubbles (3 implementations)",
    category: "rows",
    status: "not-reviewed",
    conformance: "unknown",
    summary: "THREE independent chat-bubble implementations across the file's messaging surfaces — grouped here for comparison. (1) StaffMessages native chat (agent tokens, coral mine / white incoming with coral sender label). (2) WhatsApp Cloud (coral-tint outbound + delivery ticks ✓/✓✓, read=blue). (3) Legacy WhatsApp transcript (bespoke green #d9fdd3 / beige #efeae2, hash-coloured sender names). Conformance `unknown` — which (if any) should be canonical is yours to decide.",
    keywords: ["message", "bubble", "chat", "whatsapp", "conversation", "sms", "thread"],
    sources: [
      { path: "components/messaging/StaffMessagesTab.tsx", note: "native messaging (pilot) — coral bubbles" },
      { path: "components/whatsapp/CloudConversation.tsx", note: "WhatsApp Cloud — coral-tint + delivery Ticks" },
      { path: "components/transaction/WhatsAppChat.tsx", note: "legacy transcript — green/beige, hash names" },
    ],
    variants: [
      { id: "staff", label: "Native (StaffMessages)", conformance: "uncatalogued", status: "not-reviewed", render: () => <Stage width={320}><MsgBubbleStaff /></Stage> },
      { id: "cloud", label: "WhatsApp Cloud + ticks", conformance: "uncatalogued", status: "not-reviewed", render: () => <Stage width={320}><MsgBubbleWhatsAppCloud /></Stage> },
      { id: "legacy", label: "Legacy WhatsApp (green)", conformance: "reimplementation", status: "not-reviewed", render: () => <Stage width={320}><MsgBubbleWhatsAppLegacy /></Stage> },
    ],
    render: () => <Stage width={320}><MsgBubbleStaff /></Stage>,
  },
  {
    id: "f1-journey-renderers",
    name: "Journey / stepper / timeline renderers (5 implementations)",
    category: "progress",
    status: "not-reviewed",
    conformance: "unknown",
    summary: "FIVE distinct renderers of \"a sale's progress\", each a separate implementation — grouped for comparison (the key multiple-implementations finding on this surface). (1) MilestoneTimelineStrip: 6 glossy gradient stage discs + connectors (file header). (2) StageBar: segmented bar + \"N of 6\" (list cells). (3) ChainStepTicks: 9-step drag-scroll circle track (chain cards). (4) ExchangeCelebration: 4-node TickDisc stepper (celebration). (5) ChainMiniMap: SVG spine+branch map (workspace). Conformance `unknown` — not resolved here.",
    keywords: ["journey", "stepper", "timeline", "progress", "stages", "milestones", "chain", "steps", "track"],
    sources: [
      { path: "components/transaction/MilestoneTimelineStrip.tsx", note: "6-stage glossy strip (file header)" },
      { path: "components/ui/StageBar.tsx", note: "segmented N-of-6 bar (list cells)" },
      { path: "components/chain/ChainStepTicks.tsx", note: "9-step drag-scroll track (chain cards)" },
      { path: "components/milestones/ExchangeCelebration.tsx", note: "4-node celebration stepper" },
      { path: "components/chain/ChainMiniMap.tsx", note: "SVG spine/branch map (workspace)" },
    ],
    variants: [
      { id: "strip", label: "MilestoneTimelineStrip", conformance: "canonical", status: "not-reviewed", render: () => <Stage width={340} wide><JourneyStrip /></Stage> },
      { id: "stagebar", label: "StageBar", conformance: "canonical", status: "not-reviewed", render: () => <Stage width={280}><JourneyStageBar /></Stage> },
      { id: "chainticks", label: "ChainStepTicks", conformance: "canonical", status: "not-reviewed", render: () => <Stage width={300} wide><JourneyChainTicks /></Stage> },
      { id: "celebration", label: "ExchangeCelebration", conformance: "canonical", status: "not-reviewed", render: () => <Stage width={300}><JourneyCelebration /></Stage> },
      { id: "chainmap", label: "ChainMiniMap", conformance: "canonical", status: "not-reviewed", render: () => <Stage width={260}><JourneyChainMiniMap /></Stage> },
    ],
    render: () => <Stage width={340} wide><JourneyStrip /></Stage>,
  },
];

/* Phase 1 — Batch 3: file-detail composites + a launchable domain modal.
   Faithful representations (exact structure/values from source); real shared
   sub-components mounted where imported (ProgressRing, Pill, ContactAvatar,
   ActorAvatar, PropertyThumb, StatusDot, Modal, Button). */
function NextActionDemo() {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr", gap: 16, width: "100%" }}>
      <div style={{ display: "flex", gap: 11 }}>
        <span style={{ width: 38, height: 38, borderRadius: 11, display: "grid", placeItems: "center", background: "rgba(255,107,74,0.12)", color: CORAL, flexShrink: 0 }}><BellRinging size={20} weight="fill" /></span>
        <div style={{ minWidth: 0 }}>
          <p style={{ margin: 0, fontSize: 14.5, fontWeight: 650, color: "var(--agent-text-primary,#2d1810)" }}>Chase the buyer&rsquo;s solicitor</p>
          <p style={{ margin: "2px 0 10px", fontSize: 12.5, color: CORAL, fontWeight: 600 }}>Overdue by 2 days</p>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <Button variant="primary" size="sm" style={coralBtn}><CheckCircleI size={14} weight="bold" /> Done</Button>
            <Button variant="secondary" size="sm"><Envelope size={14} weight="bold" /> Email</Button>
            <span style={{ width: 30, height: 30, borderRadius: 8, display: "grid", placeItems: "center", color: "var(--agent-text-muted,#9a8a7f)", border: "1px solid rgba(20,16,10,0.1)" }} aria-label="More"><NotePencil size={15} /></span>
          </div>
        </div>
      </div>
      <div>
        <p style={{ margin: "0 0 7px", fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--agent-text-muted,#9a8a7f)" }}>Up next</p>
        {[{ t: "Memorandum of sale", c: "#C73E3E", d: "Overdue" }, { t: "Book the survey", c: "#C97D1A", d: "Today" }, { t: "Chase searches", c: "rgba(20,16,10,0.3)", d: "In 3 days" }].map((r, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 0" }}>
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: r.c, flexShrink: 0 }} />
            <span style={{ flex: 1, fontSize: 12.5, color: "var(--agent-text-secondary,#5a3a28)" }}>{r.t}</span>
            <span style={{ fontSize: 11, color: "var(--agent-text-muted,#9a8a7f)" }}>{r.d}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
function CheckpointRowDemo({ state }: { state: "complete" | "partial" | "none" }) {
  const dot = state === "complete"
    ? <span style={{ width: 22, height: 22, borderRadius: "50%", background: "var(--agent-success,#2f9e6b)", color: "#fff", display: "grid", placeItems: "center", fontSize: 12, fontWeight: 700 }}>✓</span>
    : <span style={{ width: 22, height: 22, borderRadius: "50%", border: `2px solid ${state === "partial" ? "var(--agent-warning,#C97D1A)" : CORAL}`, display: "inline-block" }} />;
  return (
    <div style={{ display: "flex", alignItems: "flex-start", gap: 11, width: "100%" }}>
      {dot}
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ margin: 0, fontSize: 13.5, fontWeight: 600, color: "var(--agent-text-primary,#2d1810)", textDecoration: state === "complete" ? "line-through" : "none", opacity: state === "complete" ? 0.6 : 1 }}>Confirm the completion date</p>
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 5, flexWrap: "wrap" }}>
          <span style={{ fontSize: 11, color: "var(--agent-text-muted,#9a8a7f)" }}>Shown to</span>
          <ContactAvatar contact={{ name: "Jane Vendor", roleType: "vendor" }} size={17} />
          <ContactAvatar contact={{ name: "Paul Purchaser", roleType: "purchaser" }} size={17} />
          <Pill tone="warning" size="sm" outline>by 14 Dec</Pill>
          <Pill tone="danger" size="sm" outline>Blocks exchange</Pill>
        </div>
      </div>
      <span style={{ width: 28, height: 28, borderRadius: 8, display: "grid", placeItems: "center", color: "var(--agent-text-muted,#9a8a7f)" }} aria-label="More">⋮</span>
    </div>
  );
}
function SetupChecklistDemo() {
  return (
    <div style={{ width: "100%" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 14 }}>
        <ProgressRing value={62} size={52} />
        <div><p style={{ margin: 0, fontSize: 14, fontWeight: 650, color: "var(--agent-text-primary,#2d1810)" }}>5 of 8 done</p><p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--agent-text-muted,#9a8a7f)" }}>About 4 minutes left</p></div>
      </div>
      {[{ done: true, t: "Add a property photo" }, { done: true, t: "Sale details" }, { done: false, t: "Add the solicitors", cta: "Set up" }, { done: false, t: "Invite the clients to the portal", cta: "Set up" }].map((r, i) => (
        <div key={i} style={{ display: "flex", alignItems: "center", gap: 11, padding: "9px 0", borderTop: i ? "1px solid rgba(20,16,10,0.06)" : "none" }}>
          {r.done
            ? <span style={{ width: 22, height: 22, borderRadius: "50%", background: "linear-gradient(135deg,#10b981,#059669)", color: "#fff", display: "grid", placeItems: "center", fontSize: 12 }}>✓</span>
            : <span style={{ width: 22, height: 22, borderRadius: "50%", border: "2px solid rgba(20,16,10,0.16)", display: "inline-block" }} />}
          <span style={{ flex: 1, fontSize: 13.5, color: "var(--agent-text-primary,#2d1810)", opacity: r.done ? 0.6 : 1 }}>{r.t}</span>
          {r.cta && <a href="#" onClick={(e) => e.preventDefault()} style={{ fontSize: 12.5, fontWeight: 600, color: CORAL, textDecoration: "none" }}>{r.cta}</a>}
          <CaretDown size={14} style={{ color: "var(--agent-text-muted,#9a8a7f)" }} />
        </div>
      ))}
    </div>
  );
}
function MilestoneRowDemo({ state }: { state: "available" | "blocked" | "done" | "confirm" }) {
  const [v, setV] = useState("");
  const dot = state === "done"
    ? <span style={{ width: 20, height: 20, borderRadius: "50%", background: "#2563eb", color: "#fff", display: "grid", placeItems: "center", fontSize: 11 }}>✓</span>
    : state === "blocked"
      ? <span style={{ width: 20, height: 20, borderRadius: "50%", background: "rgba(20,16,10,0.08)", display: "inline-block" }} />
      : <span style={{ width: 20, height: 20, borderRadius: "50%", border: `2px solid ${state === "confirm" ? "#2563eb" : CORAL}`, boxShadow: state === "confirm" ? "0 0 0 3px rgba(37,99,235,0.22)" : "none", display: "inline-block" }} />;
  return (
    <div style={{ display: "flex", alignItems: "flex-start", gap: 11, width: "100%" }}>
      {dot}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
          <span style={{ fontSize: 13.5, fontWeight: 600, color: state === "blocked" ? "var(--agent-text-muted,#9a8a7f)" : "var(--agent-text-primary,#2d1810)" }}>Mortgage valuation booked</span>
          {state !== "blocked" && <Pill tone="brand" size="sm" outline>Last step before exchange</Pill>}
          {state === "done" && <Pill tone="info" size="sm" outline>Client portal</Pill>}
        </div>
        {state === "blocked" && <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--agent-text-muted,#9a8a7f)" }}>Previous steps must be completed first</p>}
        {state === "done" && <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 7 }}><ActorAvatar name="Jane Vendor" role="seller" size={28} /><span style={{ fontSize: 12, color: "var(--agent-text-secondary,#5a3a28)" }}>Confirmed by Jane Vendor · 12 Nov</span></div>}
        {state === "confirm" && (
          <div style={{ marginTop: 9, display: "flex", flexDirection: "column", gap: 8, maxWidth: 300 }}>
            <DateField value={v} onChange={(e) => setV(e.currentTarget.value)} />
            <div style={{ display: "flex", gap: 8 }}><Button variant="primary" size="sm" style={coralBtn}>Confirm</Button><Button variant="ghost" size="sm">Cancel</Button></div>
          </div>
        )}
      </div>
      {state === "available" && <Button variant="primary" size="sm" style={coralBtn}>Confirm</Button>}
    </div>
  );
}
function SaleHealthDemo() {
  return (
    <div style={{ width: 300 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 13.5, fontWeight: 650, color: "var(--agent-text-primary,#2d1810)" }}><House size={16} weight="fill" style={{ color: "#2f9e6b" }} /> Sale health</span>
        <Pill tone="warning" size="sm" outline>Medium risk</Pill>
      </div>
      <div style={{ height: 6, borderRadius: 3, background: "rgba(20,16,10,0.08)", overflow: "hidden", marginBottom: 8 }}><span style={{ display: "block", width: "62%", height: "100%", background: CORAL }} /></div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, color: "var(--agent-text-muted,#9a8a7f)" }}><span>62% · Enquiries</span><span>14 days on file</span></div>
    </div>
  );
}
function UndoModalDemo() {
  const [open, setOpen] = useState(false);
  return (
    <Stage width={240}>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>Undo a step…</Button>
      <Modal open={open} onClose={() => setOpen(false)} ariaLabel="Undo milestone" size="md" dismissOnBackdrop={false}>
        <ModalHeader><h3 style={{ margin: 0, fontSize: 16, fontWeight: 650, color: "#17171e" }}>Undo this step?</h3></ModalHeader>
        <ModalBody>
          <p style={{ margin: "0 0 12px", fontSize: 13.5, lineHeight: 1.55, color: "#4b5563" }}>Marking &ldquo;Mortgage offer received&rdquo; as not done will move progress from <b>62%</b> back to <b>54%</b>.</p>
          <div style={{ border: "1px solid rgba(255,107,74,0.4)", borderRadius: 10, padding: 12, fontSize: 12.5, color: "#4b5563" }}>This step was confirmed at exchange. Undoing it may reopen 3 later steps.</div>
        </ModalBody>
        <ModalFooter>
          <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>Keep it</Button>
          <Button variant="secondary" size="sm" onClick={() => setOpen(false)}>Undo step</Button>
        </ModalFooter>
      </Modal>
    </Stage>
  );
}

/* Phase 1 — Batch 6: launchable domain modals/drawers (real Modal/Drawer shells
   + faithful mock content; each independently launchable). */
function LaunchModal({ label, title, children, size = "md" }: { label: string; title: string; children: ReactNode; size?: "sm" | "md" | "lg" }) {
  const [open, setOpen] = useState(false);
  return (
    <Stage width={240}>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>{label}</Button>
      <Modal open={open} onClose={() => setOpen(false)} ariaLabel={title} size={size}>
        <ModalHeader><h3 style={{ margin: 0, fontSize: 16, fontWeight: 650, color: "#17171e" }}>{title}</h3></ModalHeader>
        <ModalBody>{children}</ModalBody>
        <ModalFooter><Button variant="ghost" size="sm" onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" size="sm" style={coralBtn} onClick={() => setOpen(false)}>Confirm</Button></ModalFooter>
      </Modal>
    </Stage>
  );
}
function LaunchDrawer({ label, title, children }: { label: string; title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Stage width={240}>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>{label}</Button>
      <Drawer open={open} onClose={() => setOpen(false)} ariaLabel={title} size="md">
        <DrawerHeader><h3 style={{ margin: 0, fontSize: 16, fontWeight: 650, color: "#17171e" }}>{title}</h3></DrawerHeader>
        <DrawerBody>{children}</DrawerBody>
        <DrawerFooter><Button variant="ghost" size="sm" onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" size="sm" style={coralBtn} onClick={() => setOpen(false)}>Save</Button></DrawerFooter>
      </Drawer>
    </Stage>
  );
}
const mbody: CSSProperties = { margin: "0 0 12px", fontSize: 13.5, lineHeight: 1.55, color: "#4b5563" };
function SentEmailLaunch() {
  const [open, setOpen] = useState(false);
  return (
    <Stage width={240}>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>View sent email</Button>
      {open && (
        <div onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 210, background: "rgba(15,15,15,0.45)", backdropFilter: "blur(3px)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: "min(560px,100%)", maxHeight: "86vh", overflow: "auto", background: "#fff", borderRadius: 16, boxShadow: "0 20px 60px rgba(10,12,22,0.4)" }}>
            <div style={{ padding: "16px 20px", borderBottom: "1px solid rgba(15,23,42,0.06)", display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
              <div><div style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: "0.05em", color: "#9ca3af", fontWeight: 700 }}>Sent email</div><p style={{ margin: "3px 0 0", fontSize: 15, fontWeight: 650, color: "#17171e" }}>Update on your sale: 14 Elm Road</p></div>
              <button onClick={() => setOpen(false)} aria-label="Close" style={{ border: 0, background: "transparent", fontSize: 18, color: "#9ca3af", cursor: "pointer" }}>×</button>
            </div>
            <div style={{ padding: "14px 20px", display: "flex", alignItems: "center", gap: 10, fontSize: 12, color: "#6b7280" }}>
              {["Sent", "Delivered", "Opened"].map((s, i) => <span key={s} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><span style={{ width: 8, height: 8, borderRadius: "50%", background: i < 2 ? "#2f9e6b" : "rgba(20,16,10,0.2)" }} />{s}</span>)}
            </div>
            <div style={{ padding: "0 20px 20px" }}><div style={{ border: "1px solid rgba(15,23,42,0.08)", borderRadius: 10, padding: 16, fontSize: 13.5, color: "#374151", lineHeight: 1.6 }}>Dear Jane,<br />A quick update on your sale. The searches are back and your solicitor is reviewing them now…</div></div>
          </div>
        </div>
      )}
    </Stage>
  );
}
function SnoozeLaunch() {
  return (
    <Stage width={240}>
      <Popover trigger={<Button variant="secondary" size="sm">Snooze…</Button>} preset="popover" width={232}>
        <div style={{ padding: 10 }}>
          {["Tomorrow", "In 2 days", "In 3 days", "Next week"].map((l) => <button key={l} type="button" style={{ display: "block", width: "100%", textAlign: "left", padding: "7px 9px", border: 0, background: "transparent", fontSize: 13, color: "var(--agent-text-primary,#2d1810)", borderRadius: 7, cursor: "pointer" }}>{l}</button>)}
          <div style={{ padding: "8px 9px 0", borderTop: "1px solid rgba(20,16,10,0.06)", marginTop: 4 }}><DateField /></div>
        </div>
      </Popover>
    </Stage>
  );
}

/* Phase 1 — Batch 5: composites + their constituents (representations). */
function PropertyHeroDemo() {
  return (
    <div style={{ display: "flex", gap: 0, border: "1px solid rgba(20,16,10,0.08)", borderRadius: 18, overflow: "hidden", background: "var(--agent-surface-elevated,#fff)", width: "100%" }}>
      <div style={{ flexBasis: 150, flexShrink: 0, background: "linear-gradient(135deg,#ffe8df,#ffd4c6)", display: "grid", placeItems: "center", color: CORAL }}><House size={40} weight="regular" /></div>
      <div style={{ padding: 18, flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
          <span style={{ display: "inline-flex", fontSize: 11, fontWeight: 700, padding: "3px 9px", borderRadius: 999, background: "rgba(47,158,107,0.12)", color: "#2f9e6b" }}>Under offer</span>
          <span style={svcInhouse}>In-house</span>
        </div>
        <p style={{ margin: "0 0 2px", fontSize: 22, fontWeight: 700, color: "var(--agent-text-primary,#2d1810)", lineHeight: 1.15 }}>14 Elm Road</p>
        <p style={{ margin: "0 0 12px", fontSize: 13, color: "var(--agent-text-muted,#9a8a7f)" }}>Kingswood, BS15 2QF</p>
        <div style={{ height: 6, borderRadius: 3, background: "rgba(20,16,10,0.08)", overflow: "hidden", marginBottom: 12, maxWidth: 220 }}><span style={{ display: "block", width: "62%", height: "100%", background: CORAL }} /></div>
        <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
          {[["Price", "£325,000"], ["Type", "Freehold"], ["Tenure", "Vacant"], ["Exchange", "~12 Dec"]].map(([k, v]) => (
            <div key={k}><div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--agent-text-muted,#9a8a7f)", fontWeight: 600 }}>{k}</div><div style={{ fontSize: 14, fontWeight: 650, color: "var(--agent-text-primary,#2d1810)" }}>{v}</div></div>
          ))}
        </div>
      </div>
    </div>
  );
}
function SidebarCard({ kind }: { kind: "keydates" | "agent" | "fees" | "quicklinks" }) {
  const head = (t: string) => <p style={{ margin: "0 0 10px", fontSize: 13.5, fontWeight: 650, color: "var(--agent-text-primary,#2d1810)" }}>{t}</p>;
  if (kind === "keydates") return <div style={{ width: 300 }}>{head("Key dates")}{[["Exchange (forecast)", "12 Dec"], ["Completion (forecast)", "19 Dec"]].map(([k, v]) => <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "5px 0", fontSize: 12.5 }}><span style={{ color: "var(--agent-text-muted,#9a8a7f)" }}>{k}</span><span style={{ fontWeight: 600, color: "var(--agent-text-primary,#2d1810)" }}>{v}</span></div>)}</div>;
  if (kind === "agent") return <div style={{ width: 300 }}>{head("Agent")}<div style={{ display: "flex", alignItems: "center", gap: 10 }}><UserAvatar user={{ name: "Ellis Askey" }} size={36} /><div style={{ minWidth: 0 }}><div style={{ fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary,#2d1810)" }}>Ellis Askey</div><div style={{ fontSize: 11.5, color: "var(--agent-text-muted,#9a8a7f)" }}>Kingswood Estates</div></div></div><div style={{ marginTop: 10 }}><Button variant="secondary" size="sm"><Envelope size={13} weight="bold" /> Message agent</Button></div></div>;
  if (kind === "fees") return <div style={{ width: 300 }}>{head("Fees")}{[["Our fee", "£1,200 + VAT"], ["Total", "£1,440"]].map(([k, v]) => <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "5px 0", fontSize: 12.5 }}><span style={{ color: "var(--agent-text-muted,#9a8a7f)" }}>{k}</span><span style={{ fontWeight: 600, color: "var(--agent-text-primary,#2d1810)" }}>{v}</span></div>)}</div>;
  return <div style={{ width: 300 }}>{head("Quick links")}{["Client portal", "Documents", "Stamp duty", "WhatsApp check-in"].map((l) => <a key={l} href="#" onClick={(e) => e.preventDefault()} style={{ display: "block", padding: "6px 0", fontSize: 12.5, color: CORAL, textDecoration: "none" }}>{l} →</a>)}</div>;
}
function EnquiryTrackerDemo() {
  return (
    <div style={{ width: "100%" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
        <span style={{ fontSize: 15, fontWeight: 650, color: "var(--agent-text-primary,#2d1810)" }}>Enquiries</span>
        <Pill tone="warning" size="sm" outline>Chasing</Pill>
      </div>
      <p style={{ margin: "0 0 12px", fontSize: 13, color: "var(--agent-text-secondary,#5a3a28)" }}>The buyer&rsquo;s solicitor raised enquiries. We&rsquo;re chasing the seller&rsquo;s side for replies.</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        <Button variant="primary" size="sm" style={coralBtn}>Replies sent → buyer&rsquo;s side</Button>
        <Button variant="secondary" size="sm">Mark satisfied</Button>
      </div>
      <div style={{ borderTop: "1px solid rgba(20,16,10,0.06)", paddingTop: 10 }}>
        {[["Enquiries raised", "8 Nov"], ["Chased seller", "11 Nov"]].map(([t, d]) => (
          <div key={t} style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0" }}><span style={{ width: 6, height: 6, borderRadius: "50%", background: "rgba(20,16,10,0.25)" }} /><span style={{ flex: 1, fontSize: 12, color: "var(--agent-text-secondary,#5a3a28)" }}>{t}</span><span style={{ fontSize: 11, color: "var(--agent-text-muted,#9a8a7f)" }}>{d}</span></div>
        ))}
      </div>
    </div>
  );
}
function ClientPortalDemo() {
  return (
    <div style={{ display: "flex", gap: 18, alignItems: "flex-start", flexWrap: "wrap" }}>
      <div style={{ width: 150, height: 290, borderRadius: 30, background: "linear-gradient(160deg,#20242e,#0f1117)", padding: 7, flexShrink: 0, position: "relative", boxShadow: "0 10px 30px rgba(15,23,42,0.25)" }}>
        <div style={{ position: "absolute", top: 10, left: "50%", transform: "translateX(-50%)", width: 44, height: 5, borderRadius: 3, background: "rgba(255,255,255,0.3)" }} />
        <div style={{ width: "100%", height: "100%", borderRadius: 24, background: "#fff", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, padding: 12, textAlign: "center" }}>
          <ContactAvatar contact={{ name: "Jane Vendor", roleType: "vendor" }} size={40} />
          <div style={{ fontSize: 12, fontWeight: 600, color: "#2d1810" }}>Your sale</div>
          <div style={{ fontSize: 10.5, color: "#9a8a7f" }}>14 Elm Road</div>
          <div style={{ height: 5, width: "70%", borderRadius: 3, background: "rgba(20,16,10,0.08)" }}><span style={{ display: "block", width: "62%", height: "100%", background: CORAL, borderRadius: 3 }} /></div>
        </div>
      </div>
      <div style={{ flex: 1, minWidth: 180 }}>
        <div style={{ display: "flex", gap: 6, marginBottom: 12 }}><ContactAvatar contact={{ name: "Jane Vendor", roleType: "vendor" }} size={22} /><ContactAvatar contact={{ name: "Paul Purchaser", roleType: "purchaser" }} size={22} /></div>
        <p style={{ margin: "0 0 10px", fontSize: 12.5, color: "var(--agent-text-muted,#9a8a7f)" }}>You&rsquo;re only looking — this is exactly what the client sees.</p>
        <div style={{ border: "1px solid rgba(20,16,10,0.08)", borderRadius: 12, padding: 12 }}>
          <p style={{ margin: "0 0 8px", fontSize: 12.5, fontWeight: 600, color: "var(--agent-text-primary,#2d1810)" }}>Invite a client</p>
          <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, marginBottom: 6 }}><span style={{ width: 7, height: 7, borderRadius: "50%", background: "#2f9e6b" }} />Jane — active</div>
          <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12 }}><span style={{ width: 7, height: 7, borderRadius: "50%", background: "#C97D1A" }} />Paul — invited <a href="#" onClick={(e) => e.preventDefault()} style={{ marginLeft: "auto", color: CORAL, textDecoration: "none", fontWeight: 600 }}>Resend</a></div>
        </div>
      </div>
    </div>
  );
}
function ChaseStatTiles() {
  return (
    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
      {[["Active", "3", "var(--agent-text-primary,#2d1810)"], ["Due today", "1", "#C97D1A"], ["Escalating", "0", "#C73E3E"], ["Completed", "7", "#2f9e6b"]].map(([l, n, c]) => (
        <div key={l} style={{ flex: "1 1 96px", border: "1px solid rgba(20,16,10,0.08)", borderRadius: 12, padding: "10px 12px" }}>
          <div style={{ fontSize: 22, fontWeight: 700, color: c, fontVariantNumeric: "tabular-nums" }}>{n}</div>
          <div style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: "0.04em", color: "var(--agent-text-muted,#9a8a7f)", fontWeight: 600 }}>{l}</div>
        </div>
      ))}
    </div>
  );
}
function EscalationPathDemo() {
  const rungs = [{ l: "Email solicitor", done: true }, { l: "Call solicitor", done: true }, { l: "Email buyer", cur: true }, { l: "Involve agent", done: false }];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {rungs.map((r, i) => (
        <div key={i} style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ width: 20, height: 20, borderRadius: "50%", display: "grid", placeItems: "center", fontSize: 10, fontWeight: 700, ...(r.done ? { background: "#2f9e6b", color: "#fff" } : r.cur ? { background: CORAL, color: "#fff" } : { border: "1.5px solid rgba(20,16,10,0.2)", color: "var(--agent-text-muted,#9a8a7f)" }) }}>{r.done ? "✓" : i + 1}</span>
          <span style={{ fontSize: 12.5, color: r.cur ? "var(--agent-text-primary,#2d1810)" : "var(--agent-text-secondary,#5a3a28)", fontWeight: r.cur ? 600 : 400 }}>{r.l}</span>
        </div>
      ))}
    </div>
  );
}

const FILE5_ENTRIES: ComponentEntry[] = [
  {
    id: "f1-property-hero",
    name: "PropertyHero (file header)",
    category: "cards",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The file-detail header — photo column (or map / add-photo circle fallback, right/bottom mask-fade) + status pill + service-type pill + inline-editable address (clamp(28px,3.4vw,44px)) + HeroProgress bar (count-up easeOutCubic 850ms) + a 4-cell stat row (price/type/tenure/expected-exchange) + managing-agent meta. Below 768px the controls collapse to HeroSmallControls (icon cluster → kebab). A second DARK progressor hero lives in the same file. (Representation; constituents catalogued separately.)",
    keywords: ["hero", "property", "header", "file", "address", "price", "photo", "status"],
    sources: [{ path: "components/transaction/PropertyHero.tsx", note: "agent (light) + progressor (dark) heroes; HeroProgress/HeroSaleFields/HeroSmallControls" }],
    render: () => <Stage wide pad={0}><PropertyHeroDemo /></Stage>,
  },
  {
    id: "f1-hero-status-pill",
    name: "Status / track pill (hero)",
    category: "badges",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The hero's sale-status pill (STATUS_PILL map: on the market / under offer / exchanged / completed / fell through / on hold) and the parallel track pill (TRACK_PILL / TRACK_BAR). An interactive StatusControl variant opens a status menu. (Representation.)",
    keywords: ["status", "pill", "track", "under offer", "exchanged", "on hold", "hero"],
    sources: [{ path: "components/transaction/PropertyHero.tsx", note: "STATUS_PILL / TRACK_PILL / StatusControl" }],
    variants: [
      { id: "market", label: "On the market", render: () => <Stage width={200}><span style={{ fontSize: 11, fontWeight: 700, padding: "3px 9px", borderRadius: 999, background: "rgba(37,99,235,0.12)", color: "#2563eb" }}>On the market</span></Stage> },
      { id: "offer", label: "Under offer", render: () => <Stage width={200}><span style={{ fontSize: 11, fontWeight: 700, padding: "3px 9px", borderRadius: 999, background: "rgba(47,158,107,0.12)", color: "#2f9e6b" }}>Under offer</span></Stage> },
      { id: "exchanged", label: "Exchanged", render: () => <Stage width={200}><span style={{ fontSize: 11, fontWeight: 700, padding: "3px 9px", borderRadius: 999, background: "rgba(255,107,74,0.14)", color: CORAL }}>Exchanged</span></Stage> },
      { id: "hold", label: "On hold", render: () => <Stage width={200}><span style={{ fontSize: 11, fontWeight: 700, padding: "3px 9px", borderRadius: 999, background: "rgba(201,125,26,0.14)", color: "#C97D1A" }}>On hold</span></Stage> },
    ],
    render: () => <Stage width={200}><span style={{ fontSize: 11, fontWeight: 700, padding: "3px 9px", borderRadius: 999, background: "rgba(47,158,107,0.12)", color: "#2f9e6b" }}>Under offer</span></Stage>,
  },
  {
    id: "f1-sidebar-cards",
    name: "File sidebar cards (key-dates / agent / fees / quick-links)",
    category: "cards",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The four remaining stacked sidebar cards below Sale-health — Key dates (exchange/completion forecasts + KEY_DATE_LABEL rows), Agent (UserAvatar + firm + email + Message-agent, reassign/in-house slots), Fees (AgentFeeInline, VAT math, gated by showOurFee), and Quick links (portal/documents/stamp-duty/WhatsApp/survey-quote). (Representation; real UserAvatar/Button mounted.)",
    keywords: ["sidebar", "key dates", "agent", "fees", "quick links", "card", "file"],
    sources: [{ path: "components/transaction/AgentFileSidebar.tsx", note: "the 4 cards (+ Sale-health, catalogued separately)" }],
    variants: [
      { id: "keydates", label: "Key dates", render: () => <Stage width={320}><SidebarCard kind="keydates" /></Stage> },
      { id: "agent", label: "Agent", render: () => <Stage width={320}><SidebarCard kind="agent" /></Stage> },
      { id: "fees", label: "Fees", render: () => <Stage width={320}><SidebarCard kind="fees" /></Stage> },
      { id: "quicklinks", label: "Quick links", render: () => <Stage width={320}><SidebarCard kind="quicklinks" /></Stage> },
    ],
    render: () => <Stage width={320}><SidebarCard kind="keydates" /></Stage>,
  },
  {
    id: "f1-enquiry-tracker",
    name: "EnquiryTrackerPanel (overview)",
    category: "cards",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The Overview enquiry loop — a status chip (Done/Paused/On-hold/Chased/Stalled/Chasing colour-mapped), a rest/needs-you headline + sub-line, court-aware action buttons (handover replies→buyer / raise→seller, two-tap Mark-satisfied, Still-with-them, Pause/Resume), a note input, and a movement History list (dot + note + date + court flip). (Representation; real Pill/Button mounted.)",
    keywords: ["enquiry", "tracker", "chasing", "satisfied", "court", "handover", "history", "overview"],
    sources: [{ path: "components/transaction/EnquiryTrackerPanel.tsx", note: "court-aware state machine" }, { path: "components/transaction/EnquiryTrackerSection.tsx", note: "server wrapper" }],
    render: () => <Stage width={400} wide><EnquiryTrackerDemo /></Stage>,
  },
  {
    id: "f1-client-portal-preview",
    name: "ClientPortalPreview (client-portal tab)",
    category: "cards",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The read-only portal window — a live /portal/{token} iframe inside a 390px phone bezel (radius 52, notch), with a client switcher (sliding pills ≤2 / ClientSwitcherDropdown 3+), a loading shimmer, a mobile full-screen liquid-spring immerse (createSpring 0.5/0.12/0, geometry lerp), and a right column with an InviteCard (seller/buyer toggle, coral CTA) + ResendList (per-client status dots). (Representation; real ContactAvatar mounted; iframe shown as a static phone.)",
    keywords: ["portal", "preview", "phone", "bezel", "iframe", "client", "invite", "resend", "switcher"],
    sources: [{ path: "components/transaction/ClientPortalPreview.tsx", note: "phone bezel + switcher + InviteCard + ResendList + liquid-spring immerse" }],
    render: () => <Stage wide pad={16}><ClientPortalDemo /></Stage>,
  },
  {
    id: "f1-chase-stat-tiles",
    name: "Chase overview stat tiles",
    category: "cards",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The Chase tab's 4-tile overview row — big tabular number + uppercase label, 4 tones: Active (primary), Due today (warning), Escalating (danger), Completed (success). Glass-tagged, flex 1 1 120px wrap. (Representation; distinct from the hub StatCards + StatBlock — a comparison for Phase 5.)",
    keywords: ["stat", "tile", "card", "chase", "active", "due", "escalating", "completed", "number"],
    sources: [{ path: "components/transaction/ChaseTimeline.tsx", note: "StatCard (local)" }],
    render: () => <Stage wide pad={16}><ChaseStatTiles /></Stage>,
  },
  {
    id: "f1-escalation-path",
    name: "EscalationPath (chase)",
    category: "progress",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The chase thread's escalation rungs — a numbered list where done = green filled tick, current = coral, pending = outline, with per-track labels (email → call → escalate). (Representation.)",
    keywords: ["escalation", "path", "rungs", "chase", "steps", "ladder", "progress"],
    sources: [{ path: "components/transaction/ChaseTimeline.tsx", note: "EscalationPath (local)" }],
    render: () => <Stage width={240}><EscalationPathDemo /></Stage>,
  },
];

/* Phase 1 — Batch 4: tab constituents (rows / badges / live ticker). */
function AutoChaseCountdownDemo() {
  const [iso] = useState(() => new Date(Date.now() + 3 * 24 * 3600 * 1000 + 5 * 60000).toISOString());
  return <Stage width={300}><AutoChaseCountdown iso={iso} /></Stage>;
}
function DeliveryTicks({ k }: { k: "queued" | "sent" | "delivered" | "read" | "failed" }) {
  const map = { queued: { t: "…", c: "#9a8a7f", l: "Queued" }, sent: { t: "✓", c: "#9a8a7f", l: "Sent" }, delivered: { t: "✓✓", c: "#9a8a7f", l: "Delivered" }, read: { t: "✓✓", c: "#2563eb", l: "Read" }, failed: { t: "!", c: "#C73E3E", l: "Failed" } };
  const m = map[k];
  return <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, color: "var(--agent-text-muted,#9a8a7f)" }}><span style={{ color: m.c, fontWeight: 700 }}>{m.t}</span>{m.l}</span>;
}
function ChaseEventRowDemo() {
  return (
    <div style={{ display: "flex", gap: 11, width: "100%" }}>
      <span style={{ width: 28, height: 28, borderRadius: "50%", display: "grid", placeItems: "center", background: "rgba(37,99,235,0.1)", color: "#2563eb", flexShrink: 0 }}><Envelope size={14} weight="bold" /></span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary,#2d1810)" }}>Chased the buyer&rsquo;s solicitor</p>
        <p style={{ margin: "1px 0 0", fontSize: 12, fontStyle: "italic", color: "var(--agent-text-muted,#9a8a7f)" }}>Re: searches and enquiries</p>
        <div style={{ display: "flex", alignItems: "center", gap: 7, marginTop: 5 }}>
          <ActorAvatar name="Alex Agent" role="agent" size={20} /><span style={{ fontSize: 11.5, color: "var(--agent-text-secondary,#5a3a28)" }}>Alex Agent</span>
        </div>
      </div>
      <div style={{ textAlign: "right", flexShrink: 0 }}><div style={{ fontSize: 11, color: "var(--agent-text-muted,#9a8a7f)" }}>12 Nov, 9:14</div><div style={{ marginTop: 3 }}><DeliveryTicks k="delivered" /></div></div>
    </div>
  );
}
function ManualTaskCardDemo({ done }: { done?: boolean }) {
  return (
    <div style={{ display: "flex", alignItems: "flex-start", gap: 10, width: "100%", opacity: done ? 0.6 : 1 }}>
      <input type="checkbox" defaultChecked={done} style={{ width: 16, height: 16, accentColor: CORAL, marginTop: 2 }} readOnly />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
          <span style={{ fontSize: 13.5, color: "var(--agent-text-primary,#2d1810)", textDecoration: done ? "line-through" : "none" }}>Confirm the completion date with both sides</span>
          <Pill tone="brand" size="sm" outline>From agent</Pill>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 6 }}>
          <button type="button" style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, color: "var(--agent-text-muted,#9a8a7f)", border: "1px solid rgba(20,16,10,0.1)", borderRadius: 7, padding: "3px 8px", background: "transparent" }}><CalendarBlankI size={13} /> By 14 Dec</button>
        </div>
      </div>
      <span style={{ color: "var(--agent-text-muted,#9a8a7f)", fontSize: 16 }} aria-label="Remove">×</span>
    </div>
  );
}
function ChainPanelRowDemo() {
  const nodes = [{ c: "#2f9e6b", n: 1, a: "12 Elm Road", s: "Claimed · Oak Estates", p: 80 }, { c: "#FF6B4A", n: 2, a: "8 Birch Lane", s: "Your sale", p: 55 }, { c: "#C97D1A", n: 3, a: "3 Maple Close", s: "Invited", p: 0 }];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%" }}>
      {nodes.map((nd, i) => (
        <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", border: "1px solid rgba(20,16,10,0.08)", borderRadius: 10, background: "var(--agent-surface-elevated,#fff)" }}>
          <span style={{ width: 22, height: 22, borderRadius: "50%", background: nd.c, color: "#fff", display: "grid", placeItems: "center", fontSize: 11, fontWeight: 700, flexShrink: 0 }}>{nd.n}</span>
          <PropertyThumb size={34} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary,#2d1810)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{nd.a}</p>
            <p style={{ margin: "1px 0 0", fontSize: 11, color: "var(--agent-text-muted,#9a8a7f)" }}>{nd.s}</p>
          </div>
          <div style={{ width: 54, flexShrink: 0 }}><div style={{ height: 5, borderRadius: 3, background: "rgba(20,16,10,0.08)", overflow: "hidden" }}><span style={{ display: "block", width: `${nd.p}%`, height: "100%", background: CORAL }} /></div></div>
        </div>
      ))}
    </div>
  );
}

const FILE4_ENTRIES: ComponentEntry[] = [
  {
    id: "f1-autochase-countdown",
    name: "AutoChaseCountdown (live ticker)",
    category: "progress",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The reminders-tab \"on autopilot\" live countdown — SSR-stable placeholder then a setInterval(1s) ticker: a days breakdown (\"5d 21h 15m 09s\") beyond 48h, else \"Hh Mm Ss\", with a \"tomorrow at 10:30am\" send-moment. A `pausedUntil` shows a static \"resumes …\" line instead. De-tinted (transparent + hairline, green Clock glyph, tabular-nums). Mounted LIVE below (ticks in real time).",
    keywords: ["countdown", "timer", "autopilot", "auto chase", "ticker", "live", "reminder"],
    sources: [{ path: "components/reminders/AutoChaseCountdown.tsx", note: "mounts with an `iso` prop; self-animating" }],
    render: () => <AutoChaseCountdownDemo />,
  },
  {
    id: "f1-reminder-statuspills",
    name: "Reminder status pills",
    category: "badges",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The reminder-surface status pill family (StatusPill + composers) — UrgencyPill (escalated/overdue = danger, due today = warning, upcoming = muted; chased → muted), SidePill (buyer = info, seller = warning + role icon), BlocksExchangePill (danger), ManualPill, FallbackPill (kind-specific). Outline by default (de-tinted 2026-11-22); the label collapses to icon-only on narrow screens. (Representation; real Pill mounted.)",
    keywords: ["status", "pill", "urgency", "overdue", "due today", "side", "buyer", "seller", "blocks exchange", "reminder"],
    sources: [{ path: "components/reminders/StatusPill.tsx", note: "collapsing-label pill" }, { path: "components/reminders/status-pills.tsx", note: "UrgencyPill/SidePill/BlocksExchangePill/ManualPill/FallbackPill" }],
    variants: [
      { id: "urgency", label: "Urgency", render: () => <Stage width={320}><div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}><Pill tone="danger" size="sm" outline>Overdue</Pill><Pill tone="warning" size="sm" outline>Due today</Pill><Pill tone="muted" size="sm" outline>Upcoming</Pill></div></Stage> },
      { id: "side", label: "Side", render: () => <Stage width={260}><div style={{ display: "flex", gap: 7 }}><Pill tone="info" size="sm" outline>Buyer</Pill><Pill tone="warning" size="sm" outline>Seller</Pill></div></Stage> },
      { id: "other", label: "Blocks / manual", render: () => <Stage width={300}><div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}><Pill tone="danger" size="sm" outline>Blocks exchange</Pill><Pill tone="brand" size="sm" outline>Manual</Pill></div></Stage> },
    ],
    render: () => <Stage width={320}><div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}><Pill tone="danger" size="sm" outline>Overdue</Pill><Pill tone="warning" size="sm" outline>Due today</Pill><Pill tone="muted" size="sm" outline>Upcoming</Pill></div></Stage>,
  },
  {
    id: "f1-delivery-ticks",
    name: "Delivery status (ticks / dot)",
    category: "badges",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "Message/email delivery state — WhatsApp-style Ticks (queued … / sent ✓ / delivered ✓✓ / read = blue ✓✓ / failed = red !) in CloudConversation, and the DeliveryDot (sent grey / delivered green / bounced red) in the activity + chase timelines. Two parallel delivery indicators. (Representation.)",
    keywords: ["delivery", "ticks", "read receipt", "sent", "delivered", "bounced", "status", "whatsapp", "email"],
    sources: [{ path: "components/whatsapp/CloudConversation.tsx", note: "Ticks (✓/✓✓/blue/red)" }, { path: "components/activity/ActivityTimeline.tsx", note: "DeliveryDot (grey/green/red)" }],
    variants: [
      { id: "ticks", label: "WhatsApp ticks", render: () => <Stage width={300}><div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>{(["queued", "sent", "delivered", "read", "failed"] as const).map((k) => <DeliveryTicks key={k} k={k} />)}</div></Stage> },
      { id: "dot", label: "Delivery dot", render: () => <Stage width={260}><div style={{ display: "flex", gap: 14 }}>{[["#9a8a7f", "Sent"], ["#2f9e6b", "Delivered"], ["#C73E3E", "Bounced"]].map(([c, l]) => <span key={l} style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, color: "var(--agent-text-muted,#9a8a7f)" }}><span style={{ width: 7, height: 7, borderRadius: "50%", background: c }} />{l}</span>)}</div></Stage> },
    ],
    render: () => <Stage width={300}><div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>{(["sent", "delivered", "read", "failed"] as const).map((k) => <DeliveryTicks key={k} k={k} />)}</div></Stage>,
  },
  {
    id: "f1-chase-event-row",
    name: "Chase/activity event row",
    category: "rows",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "A timeline event row (chase + activity feeds) — a category icon in a ringed circle (email/auto/team/danger/success/milestone/movement/calendar/hold, colour-mapped; dashed ring for future), title + italic subject, an ActorIdentity (system bolt / UserAvatar / ContactAvatar), a right-column timestamp + delivery-status chip, and a \"View email →\" action. (Representation; real ActorAvatar mounted.)",
    keywords: ["timeline", "event", "row", "chase", "activity", "email", "actor", "delivery"],
    sources: [{ path: "components/transaction/ChaseTimeline.tsx", note: "EventRow/FutureRow + ActorIdentity + delivery chip" }, { path: "components/activity/ActivityTimeline.tsx", note: "comm card (parallel)" }],
    render: () => <Stage width={400} wide><ChaseEventRowDemo /></Stage>,
  },
  {
    id: "f1-manual-task-card",
    name: "ManualTaskCard (to-do row)",
    category: "rows",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "A Todos-tab task row — coral checkbox (bounce on complete), title (line-through when done), a \"From agent\"/\"Review\" Pill, an inline progressor-note, a due-date button opening a reschedule Popover, and a × remove. Reveal/flash/exit motion (agent-reveal-in / agent-row-flash 700ms / agent-row-exit 150ms). (Representation; real Pill mounted.)",
    keywords: ["todo", "task", "row", "checkbox", "from agent", "due date", "manual", "complete"],
    sources: [{ path: "components/todos/ManualTaskCard.tsx", note: "checkbox + pills + reschedule Popover" }],
    states: [
      { id: "open", label: "Open", render: () => <Stage width={380} wide><ManualTaskCardDemo /></Stage> },
      { id: "done", label: "Done", render: () => <Stage width={380} wide><ManualTaskCardDemo done /></Stage> },
    ],
    render: () => <Stage width={380} wide><ManualTaskCardDemo /></Stage>,
  },
  {
    id: "f1-chain-panelrow",
    name: "ChainMapPanel row (chain tab)",
    category: "rows",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "A compact chain-tab link row — a numbered pin (5-state CHAIN_STATUS_COLOR: yours coral / completed / claimed green / invited amber / unclaimed grey), PropertyThumb (40), address line1/line2, a status label (\"by {claimer}\" / \"· agency\"), a progress bar (with a coral overshoot layer when check-in ticks exceed real %), withdrawal badges, and a ⋮ RowMenu Popover. (Representation; real PropertyThumb mounted.)",
    keywords: ["chain", "row", "link", "pin", "numbered", "property", "progress", "claimed", "invited"],
    sources: [{ path: "components/chain/ChainMapPanel.tsx", note: "PanelRow + TreeRow rails + RowMenu Popover + InsertStrip" }],
    render: () => <Stage width={400} wide><ChainPanelRowDemo /></Stage>,
  },
];

const FILE3_ENTRIES: ComponentEntry[] = [
  {
    id: "f1-next-action",
    name: "NextActionCard (overview next-step)",
    category: "cards",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The Overview tab's \"what to do next\" hero — a leading state glyph (Fire default / BellRinging overdue / Bell due / Zzz snoozed / Clock upcoming / Siren escalated / ArrowsClockwise auto / LinkBreak chain / SealCheck confirm), title + colour-coded due line, action buttons (Phone/Envelope/CheckCircle), a DotsThree overflow + snooze slot, and an \"Up next\" queue (ReminderRow dots: overdue red / today amber / later muted). Two-column na-two grid ≥768px, stacks mobile. (Representation; real Button mounted.)",
    keywords: ["next action", "next step", "overview", "reminder", "due", "snooze", "up next", "hero"],
    sources: [{ path: "components/transaction/NextActionCard.tsx", note: "presentational" }, { path: "components/transaction/NextActionCardConsumer.tsx", note: "logic (snooze/ghost/confirm cases)" }],
    render: () => <Stage wide pad={18}><NextActionDemo /></Stage>,
  },
  {
    id: "f1-checkpoint-row",
    name: "Checkpoint row (overview checkpoints)",
    category: "rows",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "A CheckpointsPanel row — status dot (complete = tick on success green / partial = amber ring / none = coral ring), label (line-through when done), per-person identity chips (ContactAvatar 17 + \"Shown to\"), an amber \"by {date}\" target pill, a red \"Blocks exchange\" pill, and a ⋯ Popover overflow (Nudge / Remove). (Representation; real ContactAvatar + Pill mounted.)",
    keywords: ["checkpoint", "row", "shown to", "blocks exchange", "status dot", "overflow", "nudge"],
    sources: [{ path: "components/transaction/CheckpointsPanel.tsx", note: "checkpoint row + composer + Popover menu" }],
    states: [
      { id: "complete", label: "Complete", render: () => <Stage width={380} wide><CheckpointRowDemo state="complete" /></Stage> },
      { id: "partial", label: "Partial", render: () => <Stage width={380} wide><CheckpointRowDemo state="partial" /></Stage> },
      { id: "none", label: "Not shown", render: () => <Stage width={380} wide><CheckpointRowDemo state="none" /></Stage> },
    ],
    render: () => <Stage width={380} wide><CheckpointRowDemo state="partial" /></Stage>,
  },
  {
    id: "f1-setup-checklist",
    name: "FileSetupChecklist",
    category: "cards",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The Setup tab checklist — a 52px ProgressRing (count-up easeOutCubic 750ms) + done/total + est-minutes, an emerald completion banner, and accordion rows (done = emerald-gradient tick disc / empty ring, title, Set up/Open CTA, CaretDown), with inline editors (photo/details/date) and relational rows (PersonValue avatars / PortalRosterRow invite status). (Representation; real ProgressRing mounted.)",
    keywords: ["setup", "checklist", "progress ring", "accordion", "onboarding", "file setup", "relational"],
    sources: [{ path: "components/transaction/FileSetupChecklist.tsx", note: "ProgressRing + accordion rows + RelationalCard/PortalRosterRow/RelationalEmpty" }],
    render: () => <Stage width={360} pad={18}><SetupChecklistDemo /></Stage>,
  },
  {
    id: "f1-milestone-row",
    name: "MilestoneRow (steps)",
    category: "rows",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The Steps-tab milestone row (the richest component on the surface, 1283 lines) — state dot (done blue / locked grey / available coral ring; turns filled blue + 3px ring while the date box is open), a chip row (gate/slowness/staleness/client-chase chips), a completed disclosure (ActorAvatar 34 + \"Confirmed by\" + channel Pill + fact grid), an inline confirm form (DateField + survey-level/surveyor fields), Confirm / Not-required / Cancel actions, and a SlideToConfirm on mobile. (Representation; real Pill/ActorAvatar/DateField/Button mounted.)",
    keywords: ["milestone", "row", "step", "confirm", "state dot", "blocked", "not required", "slide to confirm"],
    sources: [{ path: "components/milestones/MilestoneRow.tsx", note: "1283 lines; spawns Survey/Undo/Reconciliation/Change-date modals" }],
    states: [
      { id: "available", label: "Available", render: () => <Stage width={400} wide><MilestoneRowDemo state="available" /></Stage> },
      { id: "blocked", label: "Blocked", render: () => <Stage width={400} wide><MilestoneRowDemo state="blocked" /></Stage> },
      { id: "confirm", label: "Confirm form", render: () => <Stage width={400} wide><MilestoneRowDemo state="confirm" /></Stage> },
      { id: "done", label: "Done (disclosure)", render: () => <Stage width={400} wide><MilestoneRowDemo state="done" /></Stage> },
    ],
    render: () => <Stage width={400} wide><MilestoneRowDemo state="available" /></Stage>,
  },
  {
    id: "f1-sidebar-health",
    name: "Sale-health card (file sidebar)",
    category: "cards",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The file sidebar's top card — a Heartbeat status glyph + \"Sale health\", a risk badge (Low/Medium/High via calculateRiskScore + RISK_CONFIG), a progress bar + current phase (PHASE_LABELS), time-on-file, and last-activity relative time. One of five stacked sidebar cards (Sale-health / Key-dates / Agent / Fees / Quick-links). (Representation.)",
    keywords: ["sale health", "sidebar", "risk", "progress", "phase", "heartbeat", "card"],
    sources: [{ path: "components/transaction/AgentFileSidebar.tsx", note: "Sale-health card (+ Key-dates/Agent/Fees/Quick-links)" }, { path: "components/transaction/SidebarPanel.tsx", note: "server fan-out" }],
    render: () => <Stage width={320}><SaleHealthDemo /></Stage>,
  },
  {
    id: "f1-undo-modal",
    name: "UndoMilestoneModal (launchable)",
    category: "modals",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The undo-a-step confirm — a ui/Modal (size md, non-dismissable backdrop) with a progress %→% delta line and, for cascade undos, radio option cards + a \"confirmed at exchange\" warning. Launch it below. (Representation content inside the real Modal shell; one of ~28 domain modals/drawers on this surface.)",
    keywords: ["undo", "modal", "confirm", "milestone", "cascade", "reopen"],
    sources: [{ path: "components/milestones/UndoMilestoneModal.tsx", note: "uses ui/Modal (zLayer escalated)" }],
    render: () => <UndoModalDemo />,
  },
];

/* Phase 1 — Batch 2: file-hero constituents (independently inspectable). */
const FILE2_ENTRIES: ComponentEntry[] = [
  {
    id: "f1-service-pill",
    name: "Service-type pill (file hero)",
    category: "identity",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The hero's service-type identity pill — who's progressing the sale. 'In-house' is a neutral coral-outline pill (coral on hover); 'Managed by TSP' and 'Managed by {business}' are solid coral (business name clamped 160px + tooltip). When switchable it becomes a ⇄ swap button opening SwitchServiceTypeModal.",
    keywords: ["service", "pill", "in-house", "TSP", "managed", "swap", "identity", "progressor", "badge"],
    sources: [{ path: "components/transaction/PropertyHero.tsx", note: "servicePill + .v2-swap-btn / .v2-swap-arrow" }, { path: "components/transaction/SwitchServiceTypeModal.tsx", note: "the swap modal" }],
    variants: [
      { id: "inhouse", label: "In-house", render: () => <Stage width={220}><span style={svcInhouse}>In-house</span></Stage> },
      { id: "tsp", label: "Managed by TSP", render: () => <Stage width={220}><span style={svcSolid}>Managed by TSP</span></Stage> },
      { id: "business", label: "Managed by {business}", render: () => <Stage width={240}><span style={{ ...svcSolid, maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", display: "inline-block" }} title="Managed by Elm Progression Ltd">Managed by Elm Progression Ltd</span></Stage> },
      { id: "swap", label: "Swap button (switchable)", render: () => <Stage width={220}><button type="button" style={{ ...svcInhouse, gap: 6, cursor: "pointer" }}>In-house <span aria-hidden style={{ fontSize: 13 }}>⇄</span></button></Stage> },
    ],
    render: () => <Stage width={220}><span style={svcInhouse}>In-house</span></Stage>,
  },
  {
    id: "f1-managing-agent",
    name: "Managing-agent identity (file hero)",
    category: "identity",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The hero meta row's managing-agent display — UserAvatar (32) + name + 'Managing this file', or a muted italic '?' chip + 'Not assigned yet'. The in-house variant shows two slots (Client manager + Progressor). Uses the shared UserAvatar (catalogued separately).",
    keywords: ["agent", "identity", "managing", "avatar", "not assigned", "owner", "file", "progressor"],
    sources: [{ path: "components/transaction/PropertyHero.tsx", note: "managing-agent meta slot (UserAvatar size 32)" }],
    variants: [
      { id: "assigned", label: "Assigned", render: () => (
        <Stage width={260}><div style={{ display: "flex", alignItems: "center", gap: 9 }}>
          <UserAvatar user={{ name: "Ellis Askey" }} size={32} />
          <div style={{ lineHeight: 1.2 }}><div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--agent-text-primary,#2d1810)" }}>Ellis Askey</div><div style={{ fontSize: 11.5, color: "var(--agent-text-muted,#9a8a7f)" }}>Managing this file</div></div>
        </div></Stage>
      ) },
      { id: "unassigned", label: "Not assigned", render: () => (
        <Stage width={260}><div style={{ display: "flex", alignItems: "center", gap: 9 }}>
          <span style={{ width: 32, height: 32, borderRadius: "50%", display: "grid", placeItems: "center", background: "rgba(20,16,10,0.05)", color: "var(--agent-text-muted,#9a8a7f)", fontStyle: "italic", fontWeight: 600 }}>?</span>
          <div style={{ fontSize: 12.5, fontStyle: "italic", color: "var(--agent-text-muted,#9a8a7f)" }}>Not assigned yet</div>
        </div></Stage>
      ) },
    ],
    render: () => (
      <Stage width={260}><div style={{ display: "flex", alignItems: "center", gap: 9 }}>
        <UserAvatar user={{ name: "Ellis Askey" }} size={32} />
        <div style={{ lineHeight: 1.2 }}><div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--agent-text-primary,#2d1810)" }}>Ellis Askey</div><div style={{ fontSize: 11.5, color: "var(--agent-text-muted,#9a8a7f)" }}>Managing this file</div></div>
      </div></Stage>
    ),
  },
];

/* Phase 1 — Batch 7: remaining tab composites + constituents (representations). */
function ActivityFilterBar() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, padding: 8, border: "1px solid rgba(20,16,10,0.08)", borderRadius: 12, width: "100%", flexWrap: "wrap" }}>
      <Button variant="secondary" size="sm">All <CaretDown size={12} weight="bold" /></Button>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, flex: 1, minWidth: 120, padding: "6px 10px", border: "1px solid rgba(20,16,10,0.1)", borderRadius: 8, color: "var(--agent-text-muted,#9a8a7f)", fontSize: 12.5 }}><MagnifyingGlass size={14} /> Search activity</span>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, color: "var(--agent-text-muted,#9a8a7f)" }}><Eye size={14} /> Portal visits</span>
    </div>
  );
}
function ActivityMilestoneCard() {
  return (
    <div style={{ display: "flex", gap: 10, width: "100%", padding: 12, border: "1px solid rgba(20,16,10,0.08)", borderRadius: 12 }}>
      <span style={{ width: 28, height: 28, borderRadius: "50%", background: "rgba(255,107,74,0.12)", color: CORAL, display: "grid", placeItems: "center", flexShrink: 0 }}><CheckCircleI size={15} weight="fill" /></span>
      <div style={{ flex: 1 }}><p style={{ margin: 0, fontSize: 13.5, color: "var(--agent-text-primary,#2d1810)" }}>Mortgage offer received</p><p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--agent-text-muted,#9a8a7f)" }}>Confirmed by the buyer</p></div>
      <Pill tone="success" size="sm" outline>Step confirmed</Pill>
    </div>
  );
}
function ActivityCommCard() {
  return (
    <div style={{ width: "100%", padding: 12, border: "1px solid rgba(20,16,10,0.08)", borderRadius: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
        <ActorAvatar name="Alex Agent" role="agent" size={22} /><span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--agent-text-primary,#2d1810)" }}>Alex Agent</span>
        <span style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, color: "var(--agent-text-muted,#9a8a7f)" }}><span style={{ width: 7, height: 7, borderRadius: "50%", background: "#2f9e6b" }} /> Delivered <a href="#" onClick={(e) => e.preventDefault()} style={{ color: CORAL, textDecoration: "none" }}>View</a></span>
      </div>
      <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary,#2d1810)" }}>Re: searches and enquiries</p>
      <p style={{ margin: "2px 0 0", fontSize: 12.5, color: "var(--agent-text-secondary,#5a3a28)" }}>Following up on the outstanding enquiries with the seller&rsquo;s solicitor…</p>
    </div>
  );
}
function NoteThreadDemo() {
  return (
    <div style={{ width: "100%" }}>
      <div style={{ display: "flex", gap: 8, marginBottom: 8 }}><UserAvatar user={{ name: "Ellis Askey" }} size={22} /><div style={{ flex: 1, background: "var(--agent-surface-subtle,rgba(45,24,16,0.03))", borderRadius: 10, padding: 10, fontSize: 12.5, color: "var(--agent-text-primary,#2d1810)" }}>Chased the solicitor again today, awaiting reply.</div></div>
      <div style={{ display: "flex", gap: 8, marginLeft: 20 }}><UserAvatar user={{ name: "Sam Progressor" }} size={18} /><div style={{ flex: 1, fontSize: 12, color: "var(--agent-text-secondary,#5a3a28)" }}>Thanks — I&rsquo;ll follow up Monday if nothing back.</div></div>
    </div>
  );
}
function ChainViewSwitch() {
  const [v, setV] = useState("timeline");
  return <SegmentedSwitch value={v} onChange={setV} ariaLabel="Chain view" options={[{ id: "timeline", label: "Timeline" }, { id: "map", label: "Map" }]} />;
}
function CascadeCard() {
  return (
    <div style={{ width: "100%", border: "1px solid rgba(201,125,26,0.3)", borderRadius: 12, padding: 14 }}>
      <p style={{ margin: "0 0 4px", fontSize: 13.5, fontWeight: 650, color: "#B07A1A" }}>The buyer below has lost their sale</p>
      <p style={{ margin: "0 0 12px", fontSize: 12.5, color: "var(--agent-text-secondary,#5a3a28)" }}>How would you like to proceed on 8 Birch Lane?</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><Button variant="secondary" size="sm">Ask to wait</Button><Button variant="secondary" size="sm">Remarket</Button><Button variant="primary" size="sm" style={coralBtn}>Keep going</Button></div>
    </div>
  );
}
function StaffMessagesDemo() {
  return (
    <div style={{ width: "100%", border: "1px solid rgba(20,16,10,0.08)", borderRadius: 14, overflow: "hidden" }}>
      <div style={{ display: "flex", padding: 6, gap: 6, borderBottom: "1px solid rgba(20,16,10,0.06)" }}>
        <button type="button" style={{ flex: 1, padding: "7px 0", fontSize: 12.5, fontWeight: 600, borderRadius: 8, border: 0, background: CORAL, color: "#fff", cursor: "pointer", boxShadow: "0 2px 6px rgba(226,69,42,0.25)" }}>Buyer</button>
        <button type="button" style={{ flex: 1, padding: "7px 0", fontSize: 12.5, fontWeight: 500, borderRadius: 8, border: 0, background: "transparent", color: "var(--agent-text-muted,#9a8a7f)", cursor: "pointer" }}>Seller <span style={{ display: "inline-block", width: 7, height: 7, borderRadius: "50%", background: CORAL, marginLeft: 3 }} /></button>
      </div>
      <div style={{ padding: 12 }}><MsgBubbleStaff /></div>
      <div style={{ display: "flex", gap: 8, padding: 10, borderTop: "1px solid rgba(20,16,10,0.06)" }}>
        <textarea placeholder="Message the buyer…" style={{ flex: 1, minHeight: 36, maxHeight: 120, padding: 8, fontSize: 13, border: "1px solid rgba(20,16,10,0.14)", borderRadius: 8, resize: "none" }} />
        <Button variant="primary" size="sm" style={coralBtn}>Send</Button>
      </div>
    </div>
  );
}
function WhatsAppChatDemo() {
  return (
    <div style={{ width: "100%", borderRadius: 12, overflow: "hidden", border: "1px solid rgba(20,16,10,0.08)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", background: "#f0f2f5" }}><span style={{ width: 30, height: 30, borderRadius: "50%", background: "#25D366", color: "#fff", display: "grid", placeItems: "center", fontWeight: 800 }}>W</span><div><div style={{ fontSize: 13, fontWeight: 600, color: "#111b21" }}>Sale of 14 Elm Road</div><div style={{ fontSize: 10.5, color: "#667781" }}>Imported · read-only</div></div></div>
      <div style={{ padding: 12, background: "#efeae2" }}><MsgBubbleWhatsAppLegacy /></div>
    </div>
  );
}
function AddTaskFormDemo() {
  return (
    <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 10 }}>
      <LabelInput field="Task" label="What needs doing?" size="sm" fullWidth accent="#FF6B4A" />
      <textarea placeholder="Notes (optional)" style={{ width: "100%", minHeight: 50, padding: 8, fontSize: 13, border: "1px solid rgba(20,16,10,0.16)", borderRadius: 8, resize: "none" }} />
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}><DateField /><label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, color: "var(--agent-text-secondary,#5a3a28)" }}><input type="checkbox" style={{ accentColor: CORAL }} /> Mark as a review</label></div>
      <div style={{ display: "flex", gap: 8 }}><Button variant="primary" size="sm" style={coralBtn}>Add to-do</Button><Button variant="ghost" size="sm">Cancel</Button></div>
    </div>
  );
}

const FILE7_ENTRIES: ComponentEntry[] = [
  {
    id: "f1-activity-timeline",
    name: "ActivityTimeline (activity feed)",
    category: "rows",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The merged activity feed (1527 lines) — a filter bar (scope Popover / search / portal-visits eye / Log-update), date-group headers + a vertical timeline line, milestone cards (SystemAvatar/ActorAvatar + sentence + Pill + View-Memo), comm cards (ActorFooter + DeliveryDot + subject/body + EmailBodyControls + attachments + channel Pill), and threaded NoteThread replies. Each constituent inspectable below. (Representation; real ActorAvatar/UserAvatar/Pill mounted.)",
    keywords: ["activity", "timeline", "feed", "comm", "note", "thread", "filter", "email", "milestone"],
    sources: [{ path: "components/activity/ActivityTimeline.tsx", note: "1527 lines" }, { path: "components/activity/ActivityTab.tsx" }, { path: "components/transaction/ActivityPanel.tsx", note: "server" }],
    variants: [
      { id: "filter", label: "Filter bar", render: () => <Stage width={400} wide><ActivityFilterBar /></Stage> },
      { id: "milestone", label: "Milestone card", render: () => <Stage width={400} wide><ActivityMilestoneCard /></Stage> },
      { id: "comm", label: "Comm card", render: () => <Stage width={400} wide><ActivityCommCard /></Stage> },
      { id: "note", label: "Note thread", render: () => <Stage width={400} wide><NoteThreadDemo /></Stage> },
    ],
    render: () => <Stage width={400} wide><ActivityCommCard /></Stage>,
  },
  {
    id: "f1-chain-view",
    name: "ChainView (chain tab body)",
    category: "navigation",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The chain-tab orchestrator (1870 lines) — a Timeline/Map view-switch (sliding pill), the chain-complete toggle, an \"Email the chain\" action, and cascade-notification respond cards (LOST_BUYER / LOST_PURCHASE / ASKED_TO_WAIT, each with its own button set). Timeline body = ChainMapPanel (catalogued), Map body = WebGL ChainGeoMap. (Representation; real SegmentedSwitch/Button mounted.)",
    keywords: ["chain", "view", "switch", "timeline", "map", "cascade", "lost buyer", "respond"],
    sources: [{ path: "components/chain/ChainDrawer.tsx", note: "ChainView (inline + drawer variants)" }, { path: "components/chain/ChainTabPanel.tsx" }],
    variants: [
      { id: "switch", label: "View switch", render: () => <Stage width={240}><ChainViewSwitch /></Stage> },
      { id: "cascade", label: "Cascade respond card", render: () => <Stage width={400} wide><CascadeCard /></Stage> },
    ],
    render: () => <Stage width={400} wide><CascadeCard /></Stage>,
  },
  {
    id: "f1-staff-messages",
    name: "StaffMessagesTab (native messaging)",
    category: "cards",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The pilot native-messaging tab — a Buyer/Seller side switcher (active = coral filled + shadow; unread coral dot on the inactive side), a bubble conversation (catalogued separately), and an auto-growing composer (Enter-to-send, coral Send). Self-contained, agent-token, light+dark. (Representation.)",
    keywords: ["messages", "native", "chat", "side switcher", "buyer", "seller", "composer", "pilot"],
    sources: [{ path: "components/messaging/StaffMessagesTab.tsx", note: "pilot-gated; own <style>" }],
    render: () => <Stage width={360} pad={0}><StaffMessagesDemo /></Stage>,
  },
  {
    id: "f1-whatsapp-chat",
    name: "WhatsAppChat (legacy transcript)",
    category: "cards",
    status: "not-reviewed",
    conformance: "reimplementation",
    summary: "The read-only imported-WhatsApp transcript — a WhatsApp-styled surface (green header avatar, beige #efeae2 backdrop), day dividers, and bubbles (outbound green #d9fdd3 / inbound white, hash-coloured sender names, linkified text, media chips). Deliberately NOT agent tokens or the Avatar primitive — its own bespoke colour system (conformance `reimplementation`). (Representation.)",
    keywords: ["whatsapp", "chat", "transcript", "green", "imported", "read only", "bubble", "legacy"],
    sources: [{ path: "components/transaction/WhatsAppChat.tsx", note: "bespoke green/beige; nameColour hash palette" }],
    render: () => <Stage width={360} pad={0}><WhatsAppChatDemo /></Stage>,
  },
  {
    id: "f1-add-task-form",
    name: "AddManualTaskForm",
    category: "forms",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The collapsible add-to-do form — title input, notes textarea, a bespoke inline property-match dropdown, an arc SegmentedControl (Mine / Your-progressor), a \"Mark as a review\" checkbox, and a DateField (auto-seeds today, or tomorrow after 3pm). Validation: past-date + review-needs-date guards. (Representation; real LabelInput/DateField/Button mounted.)",
    keywords: ["add", "task", "to-do", "form", "new", "due date", "review", "manual"],
    sources: [{ path: "components/todos/AddManualTaskForm.tsx", note: "self-contained + controlled modes" }],
    render: () => <Stage width={340} pad={16}><AddTaskFormDemo /></Stage>,
  },
  {
    id: "f1-chain-sidepanel",
    name: "ChainSidePanel (chain tab rail)",
    category: "cards",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The chain-tab right rail (replaces Sale-health) — a Seller/Buyer sliding toggle, collapsible mini-steps (Tick done/next/todo + \"Next\" pill), and a notes compose + feed (EntryRow: note/call/step/nr with SystemAvatar/ActorAvatar). Self-contained <style>; honors prefers-reduced-motion. (Representation.)",
    keywords: ["chain", "side panel", "rail", "mini steps", "notes", "toggle", "seller", "buyer"],
    sources: [{ path: "components/chain/ChainSidePanel.tsx", note: "needs getChainSidePanelData" }],
    render: () => (
      <Stage width={300}>
        <div style={{ display: "flex", gap: 6, marginBottom: 10 }}><Button variant="primary" size="sm" style={coralBtn}>Seller</Button><Button variant="secondary" size="sm">Buyer</Button></div>
        {["Instruct solicitor", "Property forms", "Searches"].map((s, i) => <div key={s} style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 0" }}><span style={{ width: 16, height: 16, borderRadius: "50%", ...(i === 0 ? { background: "#2f9e6b", color: "#fff", display: "grid", placeItems: "center", fontSize: 9 } : { border: "1.5px solid rgba(20,16,10,0.18)" }) }}>{i === 0 ? "✓" : ""}</span><span style={{ fontSize: 12.5, color: "var(--agent-text-secondary,#5a3a28)" }}>{s}</span>{i === 1 && <Pill tone="brand" size="sm" outline>Next</Pill>}</div>)}
      </Stage>
    ),
  },
  {
    id: "f1-chase-thread-constituents",
    name: "Chase thread constituents",
    category: "rows",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "ChaseTimeline's thread-list pieces — ThreadCard (side dot + title + StateChip + next-label; selected = tinted bg + 3px left border), StateChip (Pill glass dot: escalated danger / manual brand / auto info / scheduled muted / completed success), and ActorIdentity (system bolt / UserAvatar / ContactAvatar). (Representation; real Pill/ActorAvatar mounted.)",
    keywords: ["chase", "thread", "card", "state chip", "actor", "identity", "selected"],
    sources: [{ path: "components/transaction/ChaseTimeline.tsx", note: "ThreadCard / StateChip / ActorIdentity (local)" }],
    variants: [
      { id: "statechip", label: "StateChip", render: () => <Stage width={320}><div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}><Pill tone="danger" size="sm" glass dot>Escalated</Pill><Pill tone="brand" size="sm" glass dot>Manual</Pill><Pill tone="info" size="sm" glass dot>Auto</Pill><Pill tone="success" size="sm" glass dot>Completed</Pill></div></Stage> },
      { id: "threadcard", label: "ThreadCard (selected)", render: () => <Stage width={300}><div style={{ display: "flex", alignItems: "center", gap: 9, padding: "9px 11px", borderRadius: 10, background: "rgba(255,107,74,0.08)", borderLeft: `3px solid ${CORAL}` }}><span style={{ width: 8, height: 8, borderRadius: "50%", background: "#C97D1A" }} /><div style={{ flex: 1 }}><div style={{ fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary,#2d1810)" }}>Seller&rsquo;s solicitor</div><div style={{ fontSize: 11, color: "var(--agent-text-muted,#9a8a7f)" }}>Enquiries</div></div><Pill tone="brand" size="sm" glass dot>Manual</Pill></div></Stage> },
    ],
    render: () => <Stage width={320}><div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}><Pill tone="danger" size="sm" glass dot>Escalated</Pill><Pill tone="info" size="sm" glass dot>Auto</Pill><Pill tone="success" size="sm" glass dot>Completed</Pill></div></Stage>,
  },
  {
    id: "f1-setup-relational",
    name: "Setup relational rows (people / portal roster)",
    category: "rows",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "FileSetupChecklist's relational rows — RelationalCard (label/value rows with PersonValue ContactAvatars + StatusRow), PortalRosterRow (multi-client with per-client invite status: check/ready/invited/active/opted-out/bounced/missing, tone-coloured), and RelationalEmpty (coral icon + empty copy + CTA). (Representation; real ContactAvatar mounted.)",
    keywords: ["setup", "relational", "people", "portal", "roster", "invite", "status", "row"],
    sources: [{ path: "components/transaction/FileSetupChecklist.tsx", note: "RelationalCard / PortalRosterRow / RelationalEmpty" }],
    variants: [
      { id: "roster", label: "Portal roster", render: () => <Stage width={340}><div style={{ display: "flex", flexDirection: "column", gap: 8 }}>{[["Jane Vendor", "vendor", "#2f9e6b", "Active"], ["Paul Purchaser", "purchaser", "#C97D1A", "Invited"]].map(([n, r, c, s]) => <div key={n} style={{ display: "flex", alignItems: "center", gap: 9 }}><ContactAvatar contact={{ name: n, roleType: r }} size={26} /><span style={{ flex: 1, fontSize: 13, color: "var(--agent-text-primary,#2d1810)" }}>{n}</span><span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, color: c }}><span style={{ width: 7, height: 7, borderRadius: "50%", background: c }} />{s}</span></div>)}</div></Stage> },
      { id: "empty", label: "Relational empty", render: () => <Stage width={340}><div style={{ display: "flex", alignItems: "center", gap: 11, padding: 14, border: "1px dashed rgba(255,107,74,0.35)", borderRadius: 12 }}><span style={{ width: 34, height: 34, borderRadius: 9, background: "rgba(255,107,74,0.12)", color: CORAL, display: "grid", placeItems: "center" }}><UsersThree size={18} /></span><div style={{ flex: 1 }}><p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary,#2d1810)" }}>Add the solicitors</p><p style={{ margin: "1px 0 0", fontSize: 11.5, color: "var(--agent-text-muted,#9a8a7f)" }}>So we can chase the right people.</p></div><Button variant="secondary" size="sm">Add</Button></div></Stage> },
    ],
    render: () => <Stage width={340}><div style={{ display: "flex", alignItems: "center", gap: 9 }}><ContactAvatar contact={{ name: "Jane Vendor", roleType: "vendor" }} size={26} /><span style={{ flex: 1, fontSize: 13, color: "var(--agent-text-primary,#2d1810)" }}>Jane Vendor</span><span style={{ fontSize: 11.5, color: "#2f9e6b" }}>Active</span></div></Stage>,
  },
  {
    id: "f1-special-banners",
    name: "Special banners (reconcile / god-mode / view-as)",
    category: "notifications",
    status: "not-reviewed",
    conformance: "mixed",
    summary: "Three bespoke banners NOT routed through AgentBanner — the ReconcileLater \"Where's this sale up to?\" prompt (.rec-prompt), the superadmin god-mode banner (purple gradient #7c3aed→#4f46e5, ⚡), and the view-as banner (👁 \"Viewing as … read-only\" + Exit). Distinct implementations to compare against AgentBanner (conformance `mixed`). (Representation.)",
    keywords: ["banner", "reconcile", "god mode", "view as", "superadmin", "purple", "prompt"],
    sources: [{ path: "components/transaction/ReconcileLaterBanner.tsx", note: ".rec-prompt bespoke" }, { path: "app/agent/transactions/[id]/layout.tsx", note: "god-mode (inline)" }, { path: "app/agent/layout.tsx", note: "view-as banner" }],
    variants: [
      { id: "reconcile", label: "Reconcile prompt", render: () => <Stage width={400} wide><div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", borderRadius: 12, border: "1px solid rgba(255,107,74,0.3)", background: "var(--agent-surface-subtle,rgba(45,24,16,0.03))" }}><span style={{ fontSize: 13.5, fontWeight: 600, color: "var(--agent-text-primary,#2d1810)", flex: 1 }}>Where&rsquo;s this sale up to?</span><Button variant="primary" size="sm" style={coralBtn}>Catch us up</Button></div></Stage> },
      { id: "godmode", label: "God mode", render: () => <Stage width={400} wide><div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderRadius: 10, background: "linear-gradient(90deg,#7c3aed,#4f46e5)", color: "#fff" }}><span style={{ fontSize: 15 }}>⚡</span><span style={{ fontSize: 12.5, fontWeight: 600 }}>God mode: this is a live agency file.</span></div></Stage> },
      { id: "viewas", label: "View-as", render: () => <Stage width={400} wide><div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderRadius: 10, background: "rgba(37,99,235,0.1)", color: "#2563eb" }}><span>👁</span><span style={{ fontSize: 12.5, fontWeight: 600, flex: 1 }}>Viewing as Ellis Askey. Read-only.</span><a href="#" onClick={(e) => e.preventDefault()} style={{ color: "#2563eb", fontWeight: 600, textDecoration: "none" }}>Exit</a></div></Stage> },
    ],
    render: () => <Stage width={400} wide><div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderRadius: 10, background: "linear-gradient(90deg,#7c3aed,#4f46e5)", color: "#fff" }}><span style={{ fontSize: 15 }}>⚡</span><span style={{ fontSize: 12.5, fontWeight: 600 }}>God mode: this is a live agency file.</span></div></Stage>,
  },
  {
    id: "f1-bloom-entrance",
    name: "Bloom entrance (tab load-in)",
    category: "motion",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The shared tab entrance (BloomStage/TabEnter) — [data-bloom] blocks start opacity 0 + translateY(32px) + blur(12px), transitioning 520ms cubic-bezier(0.25,0,0,1) with a per-block stagger delay = min(index,14)×50ms. Replaced skeletons app-wide. (Representation of the motion; press Replay.)",
    keywords: ["bloom", "entrance", "motion", "fade up", "stagger", "tab", "load", "animation"],
    sources: [{ path: "components/agent/BloomStage.tsx" }, { path: "components/transaction/TabEnter.tsx" }],
    render: () => <Stage width={300}><BloomDemo /></Stage>,
  },
  {
    id: "f1-exchange-celebration",
    name: "ExchangeCelebration (launchable)",
    category: "modals",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The full-screen exchange celebration — a createPortal overlay (z-200) with canvas confetti (120 brand pieces, 3000ms), a hero image, a 4-node mini-stepper (MOS/Legals/Exchanged/Completion, TickDisc coral→red), date cards + CTA. Desktop pop-in / mobile bottom-sheet. Launch below (static representation — no confetti canvas). (Representation.)",
    keywords: ["celebration", "exchange", "confetti", "full screen", "overlay", "milestone", "complete"],
    sources: [{ path: "components/milestones/ExchangeCelebration.tsx", note: "createPortal z-200; canvas confetti" }],
    render: () => <ExchangeCelebrationLaunch />,
  },
];
function BloomDemo() {
  const [k, setK] = useState(0);
  return (
    <div>
      <Button variant="secondary" size="sm" onClick={() => setK((x) => x + 1)}>Replay</Button>
      <div key={k} style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}>
        {[0, 1, 2].map((i) => <div key={i} style={{ padding: 10, border: "1px solid rgba(20,16,10,0.08)", borderRadius: 10, fontSize: 12.5, color: "var(--agent-text-secondary,#5a3a28)", animation: `dsBloom 520ms cubic-bezier(0.25,0,0,1) ${i * 50}ms both` }}>Block {i + 1}</div>)}
      </div>
      <style>{`@keyframes dsBloom{from{opacity:0;transform:translateY(32px);filter:blur(12px)}to{opacity:1;transform:none;filter:none}}`}</style>
    </div>
  );
}
function ExchangeCelebrationLaunch() {
  const [open, setOpen] = useState(false);
  return (
    <Stage width={240}>
      <Button variant="primary" size="sm" style={coralBtn} onClick={() => setOpen(true)}>Celebrate exchange 🎉</Button>
      {open && (
        <div onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 200, background: "rgba(10,12,22,0.55)", display: "grid", placeItems: "center", padding: 16 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: "min(460px,100%)", background: "#fff", borderRadius: 20, padding: 24, textAlign: "center" }}>
            <p style={{ margin: "0 0 6px", fontSize: 20, fontWeight: 750, color: "var(--agent-text-primary,#2d1810)" }}>Contracts exchanged 🎉</p>
            <p style={{ margin: "0 0 18px", fontSize: 13, color: "var(--agent-text-muted,#9a8a7f)" }}>14 Elm Road is legally committed.</p>
            <div style={{ display: "flex", justifyContent: "center", marginBottom: 18 }}><JourneyCelebration /></div>
            <Button variant="primary" size="md" style={coralBtn} onClick={() => setOpen(false)}>Done</Button>
          </div>
        </div>
      )}
    </Stage>
  );
}

/* Phase 1 — Batch 8: remaining overview sub-panels + constituents + loading. */
function PersonSectionRow({ name, role, sub }: { name: string; role: string; sub: string }) {
  return <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 0" }}><ContactAvatar contact={{ name, roleType: role }} size={28} /><div style={{ flex: 1, minWidth: 0 }}><div style={{ fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary,#2d1810)" }}>{name}</div><div style={{ fontSize: 11.5, color: "var(--agent-text-muted,#9a8a7f)" }}>{sub}</div></div><span style={{ color: "var(--agent-text-muted,#9a8a7f)" }}>⋮</span></div>;
}
function OverviewCardDemo({ kind }: { kind: "chain" | "risk" | "intel" | "mortgage" }) {
  const shell = (title: string, body: ReactNode) => <div style={{ width: 300, padding: 14, border: "1px solid rgba(20,16,10,0.08)", borderRadius: 12 }}><p style={{ margin: "0 0 10px", fontSize: 13.5, fontWeight: 650, color: "var(--agent-text-primary,#2d1810)" }}>{title}</p>{body}</div>;
  if (kind === "chain") return shell("Property chain", <div style={{ display: "flex", alignItems: "center", gap: 6 }}><JourneyChainMiniMap /></div>);
  if (kind === "risk") return shell("Risk score", <div style={{ display: "flex", alignItems: "center", gap: 10 }}><ProgressRing value={38} size={46} /><div><Pill tone="warning" size="sm" outline>Medium</Pill><p style={{ margin: "6px 0 0", fontSize: 11.5, color: "var(--agent-text-muted,#9a8a7f)" }}>Enquiries slow</p></div></div>);
  if (kind === "intel") return shell("Property intel", <div style={{ fontSize: 12.5, color: "var(--agent-text-secondary,#5a3a28)", lineHeight: 1.6 }}>Last sold £265,000 (2019)<br />EPC: C · Freehold</div>);
  return shell("Mortgage expiry", <div><div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5 }}><span style={{ color: "var(--agent-text-secondary,#5a3a28)" }}>Buyer offer</span><span style={{ color: "#C97D1A", fontWeight: 600 }}>18 days</span></div></div>);
}

/* Phase 1 — Batch 9: the last renderable implementations. */
const FILE9_ENTRIES: ComponentEntry[] = [
  {
    id: "f1-chase-inline-controls",
    name: "Chase inline controls",
    category: "rows",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The chase UpNextCard controls — NextChaseControl (inline email card: To/Subject + an EmailPreviewFrame iframe + a pencil view→edit toggle + Reset/Skip/Save), RescheduleChaseControl (the Up-next date is the trigger → a date-picker Popover, AnimatedClock ticks on hover), and the UpNext pager (\"N of M\" + prev/next PagerButton). (Representation; EmailPreviewFrame iframe is a genuine blocker — shown as a static panel.)",
    keywords: ["chase", "next email", "inline", "editor", "reschedule", "pager", "up next"],
    sources: [{ path: "components/transaction/NextChaseControl.tsx" }, { path: "components/transaction/RescheduleChaseControl.tsx" }],
    variants: [
      { id: "nextemail", label: "NextChaseControl", render: () => <Stage width={360}><div style={{ border: "1px solid rgba(20,16,10,0.08)", borderRadius: 12, padding: 12 }}><div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}><span style={{ fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--agent-text-muted,#9a8a7f)" }}>Next email · standard reminder</span><NotePencil size={14} style={{ color: "var(--agent-text-muted,#9a8a7f)" }} /></div><div style={{ fontSize: 12.5, color: "var(--agent-text-secondary,#5a3a28)" }}><b>To:</b> seller&rsquo;s solicitor</div><div style={{ marginTop: 8, padding: 10, background: "var(--agent-surface-subtle,rgba(45,24,16,0.03))", borderRadius: 8, fontSize: 12, color: "var(--agent-text-muted,#9a8a7f)" }}>[ email preview iframe ]</div></div></Stage> },
      { id: "pager", label: "Up-next pager", render: () => <Stage width={240}><div style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "var(--agent-text-secondary,#5a3a28)" }}><button type="button" style={{ border: "1px solid rgba(20,16,10,0.12)", borderRadius: 7, width: 26, height: 26, background: "transparent", cursor: "pointer" }}>‹</button><span style={{ fontVariantNumeric: "tabular-nums" }}>1 of 3</span><button type="button" style={{ border: "1px solid rgba(20,16,10,0.12)", borderRadius: 7, width: 26, height: 26, background: "transparent", cursor: "pointer" }}>›</button></div></Stage> },
    ],
    render: () => <Stage width={360}><div style={{ border: "1px solid rgba(20,16,10,0.08)", borderRadius: 12, padding: 12 }}><span style={{ fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", color: "var(--agent-text-muted,#9a8a7f)" }}>Next email</span><div style={{ marginTop: 8, padding: 10, background: "var(--agent-surface-subtle,rgba(45,24,16,0.03))", borderRadius: 8, fontSize: 12, color: "var(--agent-text-muted,#9a8a7f)" }}>[ email preview iframe ]</div></div></Stage>,
  },
  {
    id: "f1-activity-composers",
    name: "Activity composers (launchable)",
    category: "modals",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The activity-feed composers — AddNoteModal (contact/solicitor pickers + \"visible in portal\" checkbox), LogUpdateModal (log a call/SMS/email), VoiceNotePanel, PasteWhatsAppPanel, DraftForEveryonePanel. Launch the modal ones below. (Representations.)",
    keywords: ["note", "log", "update", "voice", "paste", "whatsapp", "composer", "activity", "modal"],
    sources: [{ path: "components/activity/AddNoteModal.tsx" }, { path: "components/activity/LogUpdateModal.tsx" }, { path: "components/activity/VoiceNotePanel.tsx" }, { path: "components/activity/PasteWhatsAppPanel.tsx" }],
    variants: [
      { id: "note", label: "AddNoteModal", render: () => <LaunchModal label="Add a note…" title="Add a note"><textarea placeholder="Write a note…" style={{ width: "100%", minHeight: 70, padding: 8, fontSize: 13, border: "1px solid rgba(20,16,10,0.16)", borderRadius: 8 }} /><label style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 8, fontSize: 12.5 }}><input type="checkbox" style={{ accentColor: CORAL }} /> Visible in client portal</label></LaunchModal> },
      { id: "log", label: "LogUpdateModal", render: () => <LaunchModal label="Log an update…" title="Log an update"><div style={{ display: "flex", gap: 8, marginBottom: 10 }}><Button variant="secondary" size="sm">Call</Button><Button variant="secondary" size="sm">SMS</Button><Button variant="secondary" size="sm">Email</Button></div><textarea placeholder="What happened?" style={{ width: "100%", minHeight: 60, padding: 8, fontSize: 13, border: "1px solid rgba(20,16,10,0.16)", borderRadius: 8 }} /></LaunchModal> },
    ],
    render: () => <LaunchModal label="Add a note…" title="Add a note"><textarea placeholder="Write a note…" style={{ width: "100%", minHeight: 70, padding: 8, fontSize: 13, border: "1px solid rgba(20,16,10,0.16)", borderRadius: 8 }} /></LaunchModal>,
  },
  {
    id: "f1-overview-remaining",
    name: "Overview — remaining sections",
    category: "rows",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The remaining Overview pieces — HousingAssociationSection, ProfessionalsList, ClientOwnBrokerRow, ExchangePushPanel (green push-to-exchange checklist + Book CTA), ActivityNotesCard (quick notes), ChainReconnectPrompt. (Representations; real ContactAvatar/Pill mounted.)",
    keywords: ["overview", "housing association", "professionals", "own broker", "exchange push", "notes", "reconnect"],
    sources: [{ path: "components/transaction/OverviewPanel.tsx", note: "HousingAssociation/Professionals/OwnBroker/ExchangePush/ActivityNotes/ChainReconnect" }],
    variants: [
      { id: "exchangepush", label: "ExchangePushPanel", render: () => <Stage width={340}><div style={{ border: "1px solid rgba(47,158,107,0.3)", borderRadius: 12, padding: 14 }}><div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}><span style={{ fontSize: 13.5, fontWeight: 650, color: "#2f9e6b" }}>Ready to push to exchange</span></div>{["Deposit received", "Contracts signed", "Searches back"].map((s, i) => <div key={s} style={{ display: "flex", alignItems: "center", gap: 8, padding: "3px 0", fontSize: 12.5 }}><Pill tone="success" size="sm" outline>{i < 2 ? "Done" : "Pending"}</Pill>{s}</div>)}<div style={{ marginTop: 10 }}><Button variant="primary" size="sm" style={coralBtn}>Book exchange</Button></div></div></Stage> },
      { id: "professionals", label: "ProfessionalsList", render: () => <Stage width={340}><PersonSectionRow name="Hartley Surveyors" role="solicitor" sub="Surveyor" /><PersonSectionRow name="Clear Removals" role="broker" sub="Removals" /></Stage> },
      { id: "notes", label: "ActivityNotesCard", render: () => <Stage width={340}><div style={{ border: "1px solid rgba(20,16,10,0.08)", borderRadius: 12, padding: 12 }}><p style={{ margin: "0 0 8px", fontSize: 13.5, fontWeight: 650, color: "var(--agent-text-primary,#2d1810)" }}>Notes</p><div style={{ fontSize: 12.5, color: "var(--agent-text-secondary,#5a3a28)" }}>Vendor keen to complete before Christmas.</div></div></Stage> },
    ],
    render: () => <Stage width={340}><PersonSectionRow name="Hartley Surveyors" role="solicitor" sub="Surveyor" /></Stage>,
  },
  {
    id: "f1-exchange-day-control",
    name: "ExchangeDayControl",
    category: "buttons",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The milestone-strip exchange-day control — inactive = \"Start exchange day\" button; active = a coral \"Exchange day\" chip + buyer/seller authority line; locked = greyed (0.35) + Lock glyph tap-to-reveal; closedToday = weekend/holiday. Opens Start / End modals (orange #f97316). (Representation.)",
    keywords: ["exchange day", "control", "start", "locked", "closed", "button", "chip"],
    sources: [{ path: "components/transaction/ExchangeDayControl.tsx" }],
    states: [
      { id: "inactive", label: "Inactive", render: () => <Stage width={240}><Button variant="primary" size="sm" style={coralBtn}>Start exchange day</Button></Stage> },
      { id: "active", label: "Active", render: () => <Stage width={260}><span style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "6px 12px", borderRadius: 999, background: CORAL, color: "#fff", fontSize: 12.5, fontWeight: 600 }}>Exchange day</span></Stage> },
      { id: "locked", label: "Locked", render: () => <Stage width={240}><span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 999, background: "rgba(20,16,10,0.08)", color: "var(--agent-text-muted,#9a8a7f)", fontSize: 12.5, filter: "grayscale(0.35)" }}><Lock size={13} /> Exchange day</span></Stage> },
      { id: "closedToday", label: "Closed today (weekend / holiday)", render: () => <Stage width={260}><div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-start" }}><Button variant="primary" size="sm" style={coralBtn} disabled>Start exchange day</Button><span style={{ fontSize: 11.5, color: "var(--agent-text-muted,#9a8a7f)" }}>Not a working day, so exchange can&rsquo;t start today.</span></div></Stage> },
    ],
    render: () => <Stage width={240}><Button variant="primary" size="sm" style={coralBtn}>Start exchange day</Button></Stage>,
  },
  {
    id: "f1-chain-node-steps",
    name: "ChainNodeSteps (their steps)",
    category: "progress",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The chain card's \"Their steps\" view — a near/far side toggle (agent-segment-pill) embedding an OnwardPurchaseCard tracker. Lazy-fetches onward/related views. (Representation.)",
    keywords: ["chain", "their steps", "onward", "tracker", "node", "steps", "toggle"],
    sources: [{ path: "components/chain/ChainNodeSteps.tsx" }],
    render: () => <Stage width={300}><div style={{ display: "flex", gap: 6, marginBottom: 10 }}><Button variant="primary" size="sm" style={coralBtn}>Their sale</Button><Button variant="secondary" size="sm">Onward</Button></div><JourneyStageBar /></Stage>,
  },
];

const FILE8_ENTRIES: ComponentEntry[] = [
  {
    id: "f1-overview-people",
    name: "Overview people & professional sections",
    category: "rows",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The Overview PeoplePanel sections — ContactsSection (clients), SolicitorSection, BrokersSection, HousingAssociationSection, ProfessionalsList + ClientOwnBrokerRow — each a label + add control + identity rows (ContactAvatar + name + role + contact actions + ⋯ menu). (Representation; real ContactAvatar mounted.)",
    keywords: ["people", "contacts", "solicitor", "broker", "professionals", "section", "overview", "clients"],
    sources: [{ path: "components/transaction/OverviewPanel.tsx", note: "PeoplePanel → Contacts/Solicitor/Brokers/HousingAssociation/Professionals sections" }],
    variants: [
      { id: "contacts", label: "Contacts", render: () => <Stage width={340}><PersonSectionRow name="Jane Vendor" role="vendor" sub="Seller · 07700 900123" /><PersonSectionRow name="Paul Purchaser" role="purchaser" sub="Buyer · paul@email.com" /></Stage> },
      { id: "solicitor", label: "Solicitors", render: () => <Stage width={340}><PersonSectionRow name="Oakwood Legal" role="solicitor" sub="Seller's solicitor" /></Stage> },
      { id: "brokers", label: "Brokers", render: () => <Stage width={340}><PersonSectionRow name="FirstRate Mortgages" role="broker" sub="Buyer's broker" /></Stage> },
    ],
    render: () => <Stage width={340}><PersonSectionRow name="Jane Vendor" role="vendor" sub="Seller · 07700 900123" /><PersonSectionRow name="Oakwood Legal" role="solicitor" sub="Seller's solicitor" /></Stage>,
  },
  {
    id: "f1-overview-cards",
    name: "Overview sub-cards",
    category: "cards",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The Overview tab's secondary cards — PropertyChainCard (chain mini-map), RiskScoreWidget (ProgressRing + risk pill, hidden post-exchange), PropertyIntelCard (last-sold / EPC / tenure), ClientMortgageExpiryCard (per-offer days-away, red/amber tone), plus ExchangePushPanel / ActivityNotesCard / ChainReconnectPrompt. (Representations; real ProgressRing mounted.)",
    keywords: ["overview", "card", "chain", "risk", "intel", "mortgage expiry", "exchange push", "notes"],
    sources: [{ path: "components/transaction/OverviewPanel.tsx", note: "PropertyChainCard/ExchangePushPanel/ActivityNotesCard/RiskScoreWidget/PropertyIntelCard/ChainReconnectPrompt" }, { path: "components/transaction/ClientMortgageExpiryCard.tsx" }],
    variants: [
      { id: "chain", label: "PropertyChainCard", render: () => <Stage width={320}><OverviewCardDemo kind="chain" /></Stage> },
      { id: "risk", label: "RiskScoreWidget", render: () => <Stage width={320}><OverviewCardDemo kind="risk" /></Stage> },
      { id: "intel", label: "PropertyIntelCard", render: () => <Stage width={320}><OverviewCardDemo kind="intel" /></Stage> },
      { id: "mortgage", label: "MortgageExpiryCard", render: () => <Stage width={320}><OverviewCardDemo kind="mortgage" /></Stage> },
    ],
    render: () => <Stage width={320}><OverviewCardDemo kind="risk" /></Stage>,
  },
  {
    id: "f1-whatsapp-cloud",
    name: "WhatsAppCloudPanel (thread chips + composer)",
    category: "cards",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The official-number WhatsApp panel — thread chips (display name / +waId, side label, coral unread-count badge, active = coral border + text), the CloudConversation (bubbles catalogued) with a 24-hour-window-gated composer (textarea disabled + \"reply window closed\" when shut). (Representation.)",
    keywords: ["whatsapp", "cloud", "thread", "chip", "unread", "composer", "24 hour", "window"],
    sources: [{ path: "components/transaction/WhatsAppCloudPanel.tsx" }, { path: "components/whatsapp/CloudConversation.tsx", note: "composer + 24h window" }],
    render: () => (
      <Stage width={360} pad={14}>
        <div style={{ display: "flex", gap: 6, marginBottom: 10, flexWrap: "wrap" }}>
          <button type="button" style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "5px 10px", borderRadius: 999, border: `1px solid ${CORAL}`, color: CORAL, background: "transparent", fontSize: 12, cursor: "pointer" }}>Jane V. <span style={{ background: CORAL, color: "#fff", borderRadius: 999, padding: "0 5px", fontSize: 10 }}>2</span></button>
          <button type="button" style={{ padding: "5px 10px", borderRadius: 999, border: "1px solid rgba(20,16,10,0.12)", color: "var(--agent-text-muted,#9a8a7f)", background: "transparent", fontSize: 12, cursor: "pointer" }}>Paul P.</button>
        </div>
        <MsgBubbleWhatsAppCloud />
        <div style={{ marginTop: 10, padding: 8, border: "1px solid rgba(20,16,10,0.1)", borderRadius: 8, fontSize: 11.5, color: "var(--agent-text-muted,#9a8a7f)", textAlign: "center" }}>Reply window closed — template-only</div>
      </Stage>
    ),
  },
  {
    id: "f1-possible-promises",
    name: "PossiblePromisesPile (to-do)",
    category: "rows",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The internal-only folded pile of WhatsApp-scanned promises — a dashed-border disclosure (\"Possible promises\" + count + chevron), per-row title/notes (\"· no time given\"), an inline date-pick mode, and Add / Dismiss actions. (Representation.)",
    keywords: ["promises", "possible", "whatsapp", "scan", "todo", "pile", "dismiss", "internal"],
    sources: [{ path: "components/todos/PossiblePromisesPile.tsx", note: "internal viewers only" }],
    render: () => (
      <Stage width={360}>
        <div style={{ border: "1px dashed rgba(20,16,10,0.2)", borderRadius: 12, padding: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}><span style={{ fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary,#2d1810)" }}>Possible promises</span><span style={{ background: "rgba(20,16,10,0.08)", borderRadius: 999, padding: "1px 7px", fontSize: 11, fontWeight: 600 }}>2</span><CaretDown size={13} style={{ marginLeft: "auto", color: "var(--agent-text-muted,#9a8a7f)" }} /></div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "var(--agent-text-secondary,#5a3a28)" }}><span style={{ flex: 1 }}>&ldquo;I&rsquo;ll send the ID over&rdquo; · no time given</span><Button variant="secondary" size="xs">Add</Button><a href="#" onClick={(e) => e.preventDefault()} style={{ fontSize: 11.5, color: "var(--agent-text-muted,#9a8a7f)", textDecoration: "none" }}>Dismiss</a></div>
        </div>
      </Stage>
    ),
  },
  {
    id: "f1-hero-controls",
    name: "Hero controls & file markers",
    category: "navigation",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The hero's control cluster + file markers — Back pill (glass, ArrowLeft), Add/Remove-photo pills (dark glass, blur 8px), HeroSmallControls (below 768px: icon cluster → kebab menu), DemoFileMarker (\"Demo sale\" Pill + Replay), and ConfirmReviewTray (floating bottom-right pill, polls 15s, live countdown). (Representation.)",
    keywords: ["hero", "controls", "back", "photo", "kebab", "demo", "marker", "confirm tray", "pill"],
    sources: [{ path: "components/transaction/HeroSmallControls.tsx" }, { path: "components/transaction/DemoFileMarker.tsx" }, { path: "components/confirm-review/ConfirmReviewTray.tsx" }],
    variants: [
      { id: "pills", label: "Hero pills", render: () => <Stage width={300}><div style={{ display: "flex", gap: 8 }}><span style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "5px 11px", borderRadius: 999, background: "rgba(20,16,10,0.06)", fontSize: 12.5, color: "var(--agent-text-secondary,#5a3a28)" }}><ArrowLeft size={13} weight="bold" /> Back</span><span style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "5px 11px", borderRadius: 999, background: "rgba(20,16,10,0.55)", color: "#fff", fontSize: 12.5 }}><Plus size={13} weight="bold" /> Add photo</span></div></Stage> },
      { id: "demo", label: "DemoFileMarker", render: () => <Stage width={300}><div style={{ display: "flex", gap: 8, alignItems: "center" }}><Pill tone="brand" size="sm">Demo sale</Pill><Button variant="secondary" size="xs"><ArrowsClockwise size={12} /> Replay walkthrough</Button></div></Stage> },
      { id: "tray", label: "ConfirmReviewTray", render: () => <Stage width={300}><div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "9px 14px", borderRadius: 999, background: CORAL, color: "#fff", boxShadow: "0 8px 24px rgba(226,69,42,0.3)", fontSize: 12.5, fontWeight: 600 }}><SealCheckGlyph /> 2 to review · 0:45</div></Stage> },
    ],
    render: () => <Stage width={300}><div style={{ display: "flex", gap: 8 }}><span style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "5px 11px", borderRadius: 999, background: "rgba(20,16,10,0.06)", fontSize: 12.5, color: "var(--agent-text-secondary,#5a3a28)" }}><ArrowLeft size={13} weight="bold" /> Back</span><Pill tone="brand" size="sm">Demo sale</Pill></div></Stage>,
  },
  {
    id: "f1-panel-skeletons",
    name: "Panel skeletons (loading)",
    category: "loading",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The file-detail calm loading shells — SidebarPanelSkeleton (empty 320px), FilePageSkeleton (100vh), TabPanelSkeleton (rows). Skeletons were retired app-wide in favour of the bloom-in entrance (see Bloom entrance), but these calm empty shells remain as Suspense fallbacks. (Representation.)",
    keywords: ["skeleton", "loading", "placeholder", "suspense", "shell", "fallback", "calm"],
    sources: [{ path: "components/transaction/PanelSkeletons.tsx", note: "SidebarPanelSkeleton / FilePageSkeleton / TabPanelSkeleton" }],
    render: () => (
      <Stage width={320}>
        {[0, 1, 2, 3].map((i) => <div key={i} style={{ height: i === 0 ? 40 : 18, borderRadius: 8, background: "rgba(20,16,10,0.05)", marginBottom: 10, width: i === 3 ? "60%" : "100%" }} />)}
      </Stage>
    ),
  },
];
function SealCheckGlyph() { return <CheckCircleI size={15} weight="fill" />; }

const FILE6_ENTRIES: ComponentEntry[] = [
  {
    id: "f1-milestone-modals",
    name: "Milestone modals (launchable)",
    category: "modals",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The milestone-confirm modal family spawned by MilestoneRow — each a ui/Modal with a DateField / survey fields / confirm. Launch each independently below. (Real Modal shell + mock content.)",
    keywords: ["milestone", "modal", "survey", "booking", "mortgage", "confirm", "date"],
    sources: [{ path: "components/milestones/ConfirmMilestoneDateModal.tsx" }, { path: "components/milestones/SurveyBookingModal.tsx" }, { path: "components/milestones/ChangeBookingDateModal.tsx" }, { path: "components/milestones/MortgageModal.tsx" }, { path: "components/milestones/SurveyNrConfirmModal.tsx" }],
    variants: [
      { id: "confirm-date", label: "ConfirmMilestoneDate", render: () => <LaunchModal label="Confirm date…" title="Record the exchange date" size="sm"><p style={mbody}>Enter the date exchange took place so we record it on the file.</p><DateField /></LaunchModal> },
      { id: "survey-booking", label: "SurveyBooking", render: () => <LaunchModal label="Book survey…" title="Book the survey"><p style={mbody}>Record the surveyor and the booked date.</p><div style={{ display: "flex", flexDirection: "column", gap: 10 }}><LabelInput field="Surveyor" label="Surveyor firm" size="sm" fullWidth accent="#FF6B4A" /><DateField /></div></LaunchModal> },
      { id: "change-date", label: "ChangeBookingDate", render: () => <LaunchModal label="Change date…" title="Change the survey date" size="sm"><p style={mbody}>Pick the new survey date.</p><DateField /></LaunchModal> },
      { id: "mortgage", label: "Mortgage", render: () => <LaunchModal label="Mortgage…" title="Mortgage step" size="sm"><p style={mbody}>Mark the mortgage application / offer step.</p></LaunchModal> },
      { id: "nr-confirm", label: "SurveyNrConfirm", render: () => <LaunchModal label="Skip survey…" title="Skip the survey step?" size="sm"><p style={mbody}>This buyer isn&rsquo;t having a survey. Marking it not required removes it from the checklist.</p></LaunchModal> },
    ],
    render: () => <LaunchModal label="Confirm date…" title="Record the exchange date" size="sm"><p style={mbody}>Enter the date exchange took place.</p><DateField /></LaunchModal>,
  },
  {
    id: "f1-file-status-modals",
    name: "File-status modals (launchable)",
    category: "modals",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The status-change modal family (from the OnHold/Relist/ReviseExchange banners + the hero service pill) — put on hold, add a new buyer, revise the exchange date, switch service type. Launch each below.",
    keywords: ["withdraw", "on hold", "relist", "revise", "exchange", "switch service", "modal"],
    sources: [{ path: "components/transaction/WithdrawFileModal.tsx" }, { path: "components/transaction/RelistFileModal.tsx" }, { path: "components/transaction/ReviseExchangeDateModal.tsx" }, { path: "components/transaction/SwitchServiceTypeModal.tsx" }],
    variants: [
      { id: "withdraw", label: "Withdraw / on hold", render: () => <LaunchModal label="Put on hold…" title="Put this file on hold?" size="sm"><p style={mbody}>The sale pauses and chasing stops until you resume it.</p></LaunchModal> },
      { id: "relist", label: "Relist (new buyer)", render: () => <LaunchModal label="Add buyer…" title="Add a new buyer"><p style={mbody}>Record the new buyer to relist this sale.</p><LabelInput field="Email" label="Buyer email" size="sm" fullWidth accent="#FF6B4A" /></LaunchModal> },
      { id: "revise", label: "ReviseExchangeDate", render: () => <LaunchModal label="New exchange date…" title="Set a new exchange date" size="sm"><p style={mbody}>The previous date passed. Set the new target.</p><DateField /></LaunchModal> },
      { id: "switch", label: "SwitchServiceType", render: () => <LaunchModal label="Switch service…" title="Switch service type"><p style={mbody}>Who progresses this sale?</p><div style={{ display: "flex", gap: 8 }}><Button variant="secondary" size="sm">In-house</Button><Button variant="primary" size="sm" style={coralBtn}>Managed by TSP</Button></div></LaunchModal> },
    ],
    render: () => <LaunchModal label="Put on hold…" title="Put this file on hold?" size="sm"><p style={mbody}>The sale pauses and chasing stops.</p></LaunchModal>,
  },
  {
    id: "f1-file-drawers",
    name: "File drawers (launchable)",
    category: "drawers",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The right-anchored drawer family on the file surface — ReconciliationDrawer (date capture + per-step rows; becomes a centred modal when nothing outstanding), AddNodeDrawer (add a chain sale, z-2000), EmailConversationDrawer (a reply thread), ChaseDrawer (chase composer). Launch each below. (Real Drawer shell + mock content.)",
    keywords: ["drawer", "reconciliation", "add node", "chain", "email conversation", "chase", "panel"],
    sources: [{ path: "components/milestones/ReconciliationDrawer.tsx" }, { path: "components/chain/AddNodeDrawer.tsx" }, { path: "components/activity/EmailConversationDrawer.tsx", note: "(via ActivityTimeline)" }, { path: "components/chase/ChaseDrawer.tsx" }],
    variants: [
      { id: "reconcile", label: "ReconciliationDrawer", render: () => <LaunchDrawer label="Reconcile…" title="Where's this sale up to?"><p style={mbody}>Confirm the exchange / completion dates and tick the steps already done.</p><DateField /></LaunchDrawer> },
      { id: "addnode", label: "AddNodeDrawer", render: () => <LaunchDrawer label="Add to chain…" title="Add a sale to the chain"><p style={mbody}>Add a placeholder or link one of your own sales.</p><div style={{ display: "flex", flexDirection: "column", gap: 10 }}><LabelInput field="Address" label="Address" size="sm" fullWidth accent="#FF6B4A" /><LabelInput field="Email" label="Agent email" size="sm" fullWidth accent="#FF6B4A" /></div></LaunchDrawer> },
      { id: "emailconvo", label: "EmailConversationDrawer", render: () => <LaunchDrawer label="View thread…" title="Email conversation"><div style={{ display: "flex", flexDirection: "column", gap: 10 }}><div style={{ border: "1px solid rgba(20,16,10,0.08)", borderRadius: 10, padding: 10, fontSize: 13, color: "#374151" }}>Re: searches — any update?</div><div style={{ border: "1px solid rgba(20,16,10,0.08)", borderRadius: 10, padding: 10, fontSize: 13, color: "#374151" }}>Chasing the local authority, back next week.</div></div></LaunchDrawer> },
      { id: "chase", label: "ChaseDrawer", render: () => <LaunchDrawer label="Chase…" title="Chase this file"><p style={mbody}>Send a chase to the other side.</p><textarea placeholder="Add a note…" style={{ width: "100%", minHeight: 70, padding: 10, fontSize: 13, border: "1px solid rgba(20,16,10,0.16)", borderRadius: 8 }} /></LaunchDrawer> },
    ],
    render: () => <LaunchDrawer label="Reconcile…" title="Where's this sale up to?"><p style={mbody}>Confirm the dates and tick the steps done.</p><DateField /></LaunchDrawer>,
  },
  {
    id: "f1-sent-email-modal",
    name: "SentEmailModal (launchable)",
    category: "modals",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The read-only sent-email viewer (from timeline \"View email\" rows) — a centred modal on desktop / a bottom sheet ≤1024px, with an eyebrow + 2-line subject, a Sent→Delivered→Opened delivery stepper, From/To, and a sandboxed iframe body (or plain-text fallback). A bespoke overlay (not ui/Modal), z-210. Launch below. (Representation.)",
    keywords: ["sent email", "modal", "bottom sheet", "delivery", "iframe", "view email", "read only"],
    sources: [{ path: "components/transaction/SentEmailModal.tsx", note: "bespoke overlay; modal↔bottom-sheet; sandboxed iframe" }],
    render: () => <SentEmailLaunch />,
  },
  {
    id: "f1-snooze-menu",
    name: "SnoozeMenu (launchable popover)",
    category: "drawers",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The reminder snooze popover — quick gaps (Tomorrow / 2d / 3d / Next week), a DateField, an optional reason, and a working-day wake-preview (addWorkingDays). Never dismisses on scroll; AnimatedClock ticks on the trigger hover. Launch below. (Real Popover + mock content.)",
    keywords: ["snooze", "menu", "popover", "reminder", "wake", "defer", "tomorrow"],
    sources: [{ path: "components/reminders/SnoozeMenu.tsx", note: "Popover preset popover, width 232" }],
    render: () => <SnoozeLaunch />,
  },
  {
    id: "f1-chase-support-modals",
    name: "Chase support modals (launchable)",
    category: "modals",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The reminders/chase support modals — AutoChasePreview (the email that will auto-send), AddFirm (add a missing solicitor), AddClientEmail (add a missing client email so chasing can start). Launch each below.",
    keywords: ["auto chase", "preview", "add firm", "solicitor", "client email", "modal", "reminder"],
    sources: [{ path: "components/reminders/AutoChasePreviewModal.tsx" }, { path: "components/reminders/AddFirmModal.tsx" }, { path: "components/reminders/AddClientEmailModal.tsx" }],
    variants: [
      { id: "preview", label: "AutoChasePreview", render: () => <LaunchModal label="Preview chase…" title="Next auto-chase"><div style={{ border: "1px solid rgba(20,16,10,0.08)", borderRadius: 10, padding: 14, fontSize: 13, color: "#374151", lineHeight: 1.6 }}>Subject: Chasing replies — 14 Elm Road<br /><br />Dear Sirs, we&rsquo;re following up on the outstanding enquiries…</div></LaunchModal> },
      { id: "addfirm", label: "AddFirm", render: () => <LaunchModal label="Add solicitor…" title="Add a solicitor" size="sm"><LabelInput field="Firm" label="Firm name" size="sm" fullWidth accent="#FF6B4A" /></LaunchModal> },
      { id: "addemail", label: "AddClientEmail", render: () => <LaunchModal label="Add email…" title="Add the client's email" size="sm"><p style={mbody}>We need an email before we can chase.</p><LabelInput field="Email" label="Client email" size="sm" fullWidth accent="#FF6B4A" /></LaunchModal> },
    ],
    render: () => <LaunchModal label="Preview chase…" title="Next auto-chase"><div style={{ fontSize: 13, color: "#374151" }}>Subject: Chasing replies — 14 Elm Road</div></LaunchModal>,
  },
];

// ── FILE10 — blocker-resolution demos ───────────────────────────────────────

/** Fictional milestone email HTML for the EmailPreviewFrame fixture. Self-
 *  contained, inline-styled, 560px table (the real template shape) so the frame
 *  demonstrates its fit-to-content sizing. No real names, addresses or data. */
const SAMPLE_EMAIL_HTML = `<!doctype html><html><head><meta charset="utf-8"></head>
<body style="margin:0;background:#f4f2ef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
<table width="560" cellpadding="0" cellspacing="0" style="margin:0 auto;background:#ffffff;border-radius:14px;overflow:hidden;">
  <tr><td style="background:#FF6B4A;padding:22px 28px;">
    <div style="color:#ffffff;font-size:12px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;opacity:.9;">Example Estates</div>
    <div style="color:#ffffff;font-size:20px;font-weight:700;margin-top:4px;">Searches ordered on your purchase</div>
  </td></tr>
  <tr><td style="padding:26px 28px 8px;">
    <p style="margin:0 0 4px;font-size:13px;font-weight:600;color:#8a8a94;text-transform:uppercase;letter-spacing:.03em;">Searches ordered</p>
    <p style="margin:0 0 16px;font-size:16px;font-weight:600;color:#2d1810;">Your solicitor has ordered the searches.</p>
    <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#46433f;">Your solicitor has submitted the search applications to the local authority, water authority, and other relevant bodies. Searches check for things like planning permissions, flood risk, drainage rights, and other factors that could affect the property.</p>
    <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#46433f;">Searches typically take 2 to 4 weeks to come back depending on the local authority. There is nothing for you to do while you wait. We will let you know when they arrive.</p>
    <a href="#" style="display:inline-block;background:#FF6B4A;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:11px 22px;border-radius:10px;">View your portal</a>
  </td></tr>
  <tr><td style="padding:18px 28px 26px;">
    <p style="margin:0;font-size:12px;color:#9a948c;line-height:1.5;">1 Sample Street, Exampleton EX1 2AB. You are receiving this because your sale is being progressed by Example Estates.</p>
  </td></tr>
</table></body></html>`;

/** Idle / listening control stubs for the REAL DictationMic — no mic access
 *  (toggle is a no-op; analyser null draws the waveform's quiet baseline while
 *  the stop-ring keyframe still animates). */
const dmIdle: DictationControls = { status: "idle", analyser: null, toggle: () => {}, stop: () => {} };
const dmListening: DictationControls = { status: "listening", analyser: null, toggle: () => {}, stop: () => {} };
const dmDenied: DictationControls = { status: "denied", analyser: null, toggle: () => {}, stop: () => {} };

/** Fixture-based representation of the chain Map view (ChainGeoMap). NO maplibre,
 *  NO live tiles/geocoding/routes — a synthetic backdrop with fictional pins +
 *  connections, using the real shared palette (CHAIN_STATUS_COLOR/LABEL) and the
 *  real summary/legend/card structure. Clearly flagged as a representation. */
function ChainGeoMapFixture() {
  type Pin = { label: string; x: number; y: number; status: keyof typeof CHAIN_STATUS_COLOR; onward?: boolean };
  const pins: Pin[] = [
    { label: "1", x: 24, y: 74, status: "yours" },
    { label: "2", x: 40, y: 52, status: "claimed" },
    { label: "3", x: 61, y: 38, status: "invited" },
    { label: "4", x: 80, y: 22, status: "unclaimed" },
  ];
  // Moves: 1-2 and 2-3 solid (coral), 3-4 broken (dashed grey).
  const moves: { a: number; b: number; broken?: boolean }[] = [
    { a: 0, b: 1 }, { a: 1, b: 2 }, { a: 2, b: 3, broken: true },
  ];
  const sel = pins[0];
  const legend: (keyof typeof CHAIN_STATUS_COLOR)[] = ["yours", "claimed", "invited", "unclaimed"];
  const metric = (ic: ReactNode, value: string, unit: string) => (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
      <span style={{ color: "var(--agent-text-muted,#9a8a7f)", display: "inline-flex" }}>{ic}</span>
      <span style={{ display: "inline-flex", flexDirection: "column", lineHeight: 1.1 }}>
        <b style={{ fontSize: 14, fontWeight: 700, color: "#2d1810" }}>{value}</b>
        <span style={{ fontSize: 10.5, color: "#9a948c" }}>{unit}</span>
      </span>
    </span>
  );
  return (
    <div style={{ width: "100%" }}>
      <div style={{ position: "relative", width: "100%", height: 360, borderRadius: 14, overflow: "hidden", border: "1px solid rgba(23,23,30,0.08)", background: "linear-gradient(135deg,#eef3f0 0%,#e7eef3 45%,#eef1ec 100%)" }}>
        {/* Synthetic 'map' backdrop — faint abstract roads + a water shape. NOT a real tile map. */}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" width="100%" height="100%" style={{ position: "absolute", inset: 0, opacity: 0.5 }} aria-hidden>
          <path d="M-5 60 Q 30 50 55 64 T 110 58" fill="none" stroke="#cdd7dd" strokeWidth="0.6" vectorEffect="non-scaling-stroke" />
          <path d="M10 -5 Q 22 40 44 55 T 70 110" fill="none" stroke="#cdd7dd" strokeWidth="0.6" vectorEffect="non-scaling-stroke" />
          <path d="M95 0 Q 70 30 78 60 T 60 100" fill="none" stroke="#d6dee3" strokeWidth="0.5" vectorEffect="non-scaling-stroke" />
          <path d="M60 -5 Q 85 20 100 35 L 100 0 Z" fill="#dce8ef" opacity="0.7" />
        </svg>
        {/* Connector lines */}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" width="100%" height="100%" style={{ position: "absolute", inset: 0 }} aria-hidden>
          {moves.map((m, i) => {
            const p = pins[m.a], q = pins[m.b];
            return <line key={i} x1={p.x} y1={p.y} x2={q.x} y2={q.y}
              stroke={m.broken ? "#94A3B8" : "#FF6B4A"} strokeWidth={m.broken ? 2 : 2.5}
              strokeDasharray={m.broken ? "4 3" : undefined} strokeLinecap="round"
              vectorEffect="non-scaling-stroke" opacity={m.broken ? 0.7 : 0.9} />;
          })}
        </svg>
        {/* Pins */}
        {pins.map((p) => (
          <div key={p.label} style={{ position: "absolute", left: `${p.x}%`, top: `${p.y}%`, transform: "translate(-50%,-50%)", width: p.label === sel.label ? 34 : 30, height: p.label === sel.label ? 34 : 30, borderRadius: "50%", background: CHAIN_STATUS_COLOR[p.status], color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700, boxShadow: p.label === sel.label ? "0 0 0 4px rgba(255,107,74,0.28), 0 2px 8px rgba(0,0,0,0.28)" : "0 2px 6px rgba(0,0,0,0.25)", border: "2px solid #fff" }}>
            {p.label}
          </div>
        ))}
        {/* Summary strip (top-left) */}
        <div style={{ position: "absolute", top: 12, left: 12, display: "flex", gap: 16, alignItems: "center", background: "rgba(255,255,255,0.92)", backdropFilter: "blur(8px)", border: "1px solid rgba(23,23,30,0.08)", borderRadius: 12, padding: "9px 14px", boxShadow: "0 2px 10px rgba(30,20,15,0.08)" }}>
          {metric(<House size={20} weight="regular" />, "4", "properties")}
          {metric(<ShareNetwork size={20} weight="regular" />, "3", "moves")}
          {metric(<MapPin size={20} weight="regular" />, "~42", "miles total")}
          {metric(<Clock size={20} weight="regular" />, "~1h 20m", "total drive time")}
        </div>
        {/* Legend (bottom-left) */}
        <div style={{ position: "absolute", bottom: 12, left: 12, display: "flex", gap: 12, flexWrap: "wrap", background: "rgba(255,255,255,0.92)", border: "1px solid rgba(23,23,30,0.08)", borderRadius: 10, padding: "7px 11px" }}>
          {legend.map((s) => (
            <span key={s} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11.5, fontWeight: 500, color: "#46433f" }}>
              <span style={{ width: 10, height: 10, borderRadius: "50%", background: CHAIN_STATUS_COLOR[s] }} />{CHAIN_STATUS_LABEL[s]}
            </span>
          ))}
        </div>
        {/* Floating property card (for the selected pin) */}
        <div style={{ position: "absolute", left: `${sel.x}%`, top: `${sel.y}%`, transform: "translate(-50%, calc(-100% - 22px))", width: 232, background: "#fff", borderRadius: 14, border: "1px solid rgba(23,23,30,0.08)", boxShadow: "0 8px 28px rgba(30,20,15,0.2)", padding: 12 }}>
          <div style={{ display: "flex", gap: 11, alignItems: "flex-start" }}>
            <PropertyThumb photoUrl={null} size={46} />
            <div style={{ display: "flex", flexDirection: "column", minWidth: 0, gap: 2 }}>
              <span style={{ fontSize: 13.5, fontWeight: 650, color: "#2d1810" }}>1 Sample Street</span>
              <span style={{ fontSize: 12, color: "#9a948c" }}>Exampleton EX1 2AB</span>
              <span style={{ fontSize: 12, marginTop: 2 }}>
                <span style={{ color: CHAIN_STATUS_COLOR.yours, fontWeight: 650 }}>{CHAIN_STATUS_LABEL.yours}</span>
                <span style={{ color: "#9a948c" }}> · Example Estates</span>
              </span>
              <span style={{ display: "block", height: 5, borderRadius: 3, background: "rgba(23,23,30,0.08)", marginTop: 6, overflow: "hidden" }}>
                <i style={{ display: "block", height: "100%", width: "62%", background: CORAL, borderRadius: 3 }} />
              </span>
            </div>
          </div>
        </div>
        {/* Fixture flag */}
        <div style={{ position: "absolute", top: 12, right: 12, fontSize: 10.5, fontWeight: 600, color: "#6b6560", background: "rgba(255,255,255,0.92)", border: "1px dashed rgba(23,23,30,0.22)", borderRadius: 8, padding: "5px 9px" }}>
          Fixture representation · no live map tiles
        </div>
      </div>
      <p style={{ margin: "10px 2px 0", fontSize: 11.5, lineHeight: 1.5, color: "var(--agent-text-muted,#9a8a7f)" }}>
        The real <b>ChainGeoMap</b> renders a MapLibre WebGL map (Carto tiles, postcodes.io geocoding, ORS driving routes). This is a faithful <b>fixture representation</b> of its chrome (summary strip, numbered status pins, move lines, legend, selection card) on the real shared palette — it makes no tile, geocode or route requests.
      </p>
    </div>
  );
}

/** Faithful representation of the legacy Timeline LinkCard — an UNREACHABLE path
 *  in the shipped app (see entry note). Reproduces the chain-card structure with
 *  inline styles so it renders without the chain stylesheet; not a live mount
 *  (that needs a full ChainLinkV2). */
function LinkCardLegacyRepresentation() {
  return (
    <div style={{ width: "100%", maxWidth: 420 }}>
      <div style={{ display: "flex", gap: 13, background: "#fff", border: "1px solid rgba(23,23,30,0.08)", borderRadius: 16, padding: 14, boxShadow: "0 1px 3px rgba(30,20,15,0.06)" }}>
        <div style={{ width: 64, height: 64, borderRadius: 12, background: "linear-gradient(135deg,#f0ebe6,#e4ddd5)", flexShrink: 0 }} aria-hidden />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: "#9a948c", textTransform: "uppercase", letterSpacing: ".03em" }}>Position 1 of 4 <span style={{ color: "#bdb6ad" }}>· your file</span></div>
              <p style={{ margin: "3px 0 0", fontSize: 14.5, fontWeight: 650, color: "#2d1810" }}>1 Sample Street</p>
              <p style={{ margin: "1px 0 0", fontSize: 12.5, color: "#9a948c" }}>Exampleton EX1 2AB · <b style={{ color: "#6b6560" }}>Example Estates</b></p>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: "#2d1810" }}>62%</span>
                <span style={{ flex: 1, height: 6, borderRadius: 3, background: "rgba(23,23,30,0.08)", overflow: "hidden", maxWidth: 150 }}>
                  <i style={{ display: "block", height: "100%", width: "62%", background: CORAL, borderRadius: 3 }} />
                </span>
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#2d1810" }}>£485,000</div>
              <Pill tone="brand" size="sm" glass>Your file</Pill>
            </div>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 10, paddingTop: 9, borderTop: "0.5px solid rgba(23,23,30,0.08)" }}>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: CORAL }}>Open file →</span>
          </div>
        </div>
      </div>
    </div>
  );
}

const FILE10_ENTRIES: ComponentEntry[] = [
  {
    id: "f1-chain-geomap",
    name: "ChainGeoMap (chain Map view)",
    category: "cards",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The chain Map view: a MapLibre WebGL canvas plotting every chain property as a numbered status pin in chain order, with the household moves drawn between them, a summary strip (properties / moves / miles / drive time), a status legend, and a floating property/journey card on select. Shown here as a FIXTURE REPRESENTATION — a live mount makes external tile (Carto), geocode (postcodes.io) and driving-route (/api/chain/routes) requests, so this synthetic version reproduces the chrome on the real shared palette without any network calls.",
    keywords: ["chain", "map", "geo", "maplibre", "pins", "route", "fixture", "representation"],
    sources: [
      { path: "components/chain/ChainGeoMap.tsx", note: "the real WebGL component (client-only, dynamic import, ssr:false)" },
      { path: "components/chain/chain-map-shared.ts", note: "maplibre-free palette (CHAIN_STATUS_COLOR / CHAIN_STATUS_LABEL) reused by this fixture" },
    ],
    render: () => <ChainGeoMapFixture />,
  },
  {
    id: "f1-dictation-mic",
    name: "DictationMic (voice-type control)",
    category: "buttons",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The voice-dictation control on composers: a quiet neutral mic + an \"i\" tips popover (idle), swapping to a coral stop button with a pulsing ring and a live voice-memo waveform while recording. When mic access is refused it shows a blocked (slashed) mic that taps to explain how to re-enable access. The idle / recording / denied states here mount the REAL component (no microphone is requested — the toggle is a no-op and the analyser is null, so the waveform sits at its quiet baseline while the stop-ring keyframe animates). Supported statuses are idle / listening / unsupported / denied (there is no separate \"processing\" state — interim text streams live during listening).",
    keywords: ["dictation", "mic", "voice", "waveform", "recording", "speech", "composer"],
    sources: [
      { path: "components/dictation/DictationMic.tsx", note: "presentational control (real component, mounted below)" },
      { path: "components/dictation/useDictation.ts", note: "engine + DictationStatus = idle | listening | unsupported | denied" },
    ],
    states: [
      { id: "idle", label: "Idle (real component)", render: () => <Stage width={200}><div style={{ display: "flex", justifyContent: "center", color: "#2d1810" }}><DictationMic controls={dmIdle} /></div></Stage> },
      { id: "listening", label: "Recording (real component, baseline waveform)", render: () => <Stage width={240}><div style={{ display: "flex", justifyContent: "center", color: "#2d1810" }}><DictationMic controls={dmListening} /></div></Stage> },
      { id: "unsupported", label: "Unsupported (hidden)", render: () => <Stage width={240}><p style={{ margin: 0, fontSize: 12.5, color: "var(--agent-text-muted,#9a8a7f)", textAlign: "center" }}>On a browser with no SpeechRecognition (e.g. Firefox) the control returns <b>null</b> — it is hidden entirely rather than shown as a dead button.</p></Stage> },
      { id: "denied", label: "Permission denied (real component)", render: () => <Stage width={240}><div style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "center" }}><div style={{ color: "#2d1810" }}><DictationMic controls={dmDenied} /></div><p style={{ margin: 0, fontSize: 12.5, color: "var(--agent-text-muted,#9a8a7f)", textAlign: "center" }}>When mic access is refused the mic shows as blocked (slashed). Tapping it explains how to re-enable access, since a browser won&rsquo;t re-prompt once blocked.</p></div></Stage> },
    ],
    render: () => <Stage width={200}><div style={{ display: "flex", justifyContent: "center", color: "#2d1810" }}><DictationMic controls={dmIdle} /></div></Stage>,
  },
  {
    id: "f1-email-preview-frame",
    name: "EmailPreviewFrame (sandboxed email preview)",
    category: "cards",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The true-to-send email preview used by the automated-emails detail drawer and the chase-timeline next-email drawer: a sandboxed iframe that renders the email's own HTML and grows to fit it (no inner scroll), so the whole email shows as one piece. Mounted here as the REAL component fed representative fictional email HTML. It is safe to render — the sandbox is allow-same-origin only (NOT allow-scripts), so none of the markup executes; no email is generated or sent and no customer data is used.",
    keywords: ["email", "preview", "iframe", "sandbox", "srcdoc", "drawer", "fit-to-content"],
    sources: [
      { path: "components/email/EmailPreviewFrame.tsx", note: "real component, mounted below" },
      { path: "lib/email/preview-srcdoc.ts", note: "pure srcDoc restyler (white page, fluid 560px card)" },
    ],
    render: () => (
      <div style={{ width: "100%", maxWidth: 560 }}>
        <div style={{ borderRadius: 14, overflow: "hidden", border: "1px solid rgba(23,23,30,0.1)", boxShadow: "0 4px 18px rgba(30,20,15,0.1)" }}>
          <EmailPreviewFrame html={SAMPLE_EMAIL_HTML} title="Sample milestone email" minHeight={240} />
        </div>
        <p style={{ margin: "10px 2px 0", fontSize: 11.5, lineHeight: 1.5, color: "var(--agent-text-muted,#9a8a7f)" }}>
          Real component, fictional content. The iframe sandbox is <b>allow-same-origin</b> only (no scripts), and the HTML is a self-contained sample — nothing is generated, sent, or drawn from customer data.
        </p>
      </div>
    ),
  },
  {
    id: "f1-link-card",
    name: "LinkCard (legacy Timeline chain card) · unreachable",
    category: "cards",
    status: "not-reviewed",
    conformance: "unknown",
    summary: "The legacy Timeline chain card (property photo, position line, address + agency, weighted progress bar, status pill, ⋯ menu, expandable intel/chase-log body, bottom action bar). UNREACHABLE in the shipped app: ChainDrawer renders it only in the `USE_COMPACT_TIMELINE === false` branch, and that const is hard-set to `true` (ChainDrawer.tsx:1215) — the compact ChainMapPanel card superseded it. Its exported helpers (ChainCardExpand, isChainCardExpandable, chainStatusMeta, chainWithdrawalBadges) ARE still used by the compact path; only the LinkCard component render is dead. Shown as a faithful representation. Catalogued for the record only — NOT marked deprecated, not removed; any lifecycle decision is Ellis's to make separately.",
    keywords: ["chain", "link card", "timeline", "legacy", "unreachable", "dead code", "USE_COMPACT_TIMELINE"],
    sources: [
      { path: "components/chain/LinkCard.tsx", note: "the component + its still-used shared helpers" },
      { path: "components/chain/ChainDrawer.tsx", note: "USE_COMPACT_TIMELINE = true (line 1215); LinkCard tree only renders when false" },
    ],
    render: () => (
      <div style={{ width: "100%", maxWidth: 460 }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 11, fontWeight: 600, color: "#6b6560", background: "rgba(23,23,30,0.05)", border: "1px dashed rgba(23,23,30,0.2)", borderRadius: 8, padding: "5px 10px", marginBottom: 11 }}>
          Unreachable legacy · gated out by USE_COMPACT_TIMELINE = true
        </div>
        <LinkCardLegacyRepresentation />
      </div>
    ),
  },
];

// ── SET1 — settings chrome + shared primitives (demos) ──────────────────────

function LaunchAccountDrawer() {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ display: "flex", justifyContent: "center" }}>
      <Button variant="primary" size="sm" style={coralBtn} onClick={() => setOpen(true)}>Open settings drawer</Button>
      <AccountDrawer open={open} onClose={() => setOpen(false)} title="Edit teammate" subtitle="Jordan Fisher">
        <div style={{ display: "grid", gap: 14 }}>
          <AccountCard title="Their details" subtitle="Name, job title and mobile" icon={<UserI size={17} weight="regular" />}>
            <div style={{ display: "grid", gap: 10 }}>
              <LabelInput label="Full name" value="Jordan Fisher" onChange={() => {}} />
              <LabelInput label="Job title" value="Senior negotiator" onChange={() => {}} />
            </div>
          </AccountCard>
        </div>
      </AccountDrawer>
    </div>
  );
}

function SectionMasterDemo() {
  const [vals, setVals] = useState<boolean[]>([true, true, false, true, false, true]);
  const rows = ["New sale added", "Milestone completed", "Client replied", "Weekly summary", "Chain update", "Payment issues"];
  return (
    <div style={{ width: "100%", maxWidth: 440 }}>
      <AccountCard
        title="Email notifications"
        subtitle="What lands in your inbox"
        icon={<BellRinging size={17} weight="regular" />}
        headerAction={<SectionMasterControl values={vals} onSetAll={(v) => setVals(vals.map(() => v))} />}
      >
        <div style={{ display: "grid" }}>
          {rows.map((r, i) => (
            <div key={r} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "11px 0", borderTop: i === 0 ? "none" : "0.5px solid rgba(23,23,30,0.08)" }}>
              <span style={{ fontSize: 13.5, color: "var(--agent-text-primary,#2d1810)" }}>{r}</span>
              <LiquidToggle checked={vals[i]} onChange={(v: boolean) => setVals(vals.map((x, j) => (j === i ? v : x)))} />
            </div>
          ))}
        </div>
      </AccountCard>
    </div>
  );
}

function NavFrame({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <span style={LBL}>{label}</span>
      <div style={{ width: 232, background: "rgba(255,255,255,0.7)", border: "1px solid rgba(23,23,30,0.08)", borderRadius: 14, padding: "14px 10px", boxShadow: "0 1px 3px rgba(30,20,15,0.05)" }}>
        {children}
      </div>
    </div>
  );
}

/** Compact static representation of AccountShell's layout (sticky sidebar +
 *  content), which otherwise needs a full-height route + session. */
function AccountShellRepresentation() {
  return (
    <div style={{ width: "100%", display: "flex", gap: 14, height: 300, border: "1px solid rgba(23,23,30,0.08)", borderRadius: 16, overflow: "hidden", background: "linear-gradient(135deg,#f4f2ef,#eef1f4)" }}>
      <div style={{ width: 210, background: "rgba(255,255,255,0.72)", borderRight: "1px solid rgba(23,23,30,0.06)", padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}><BrandMark size={24} /><span style={{ fontSize: 13, fontWeight: 700, color: "#2d1810" }}>Settings</span></div>
        <div style={{ display: "grid", gap: 4, marginTop: 6 }}>
          {["Profile", "Billing", "Team", "Emails", "Security"].map((t, i) => (
            <div key={t} style={{ fontSize: 12.5, fontWeight: i === 0 ? 650 : 500, color: i === 0 ? CORAL : "#6b6560", background: i === 0 ? "rgba(255,107,74,0.1)" : "transparent", borderRadius: 8, padding: "7px 10px" }}>{t}</div>
          ))}
        </div>
        <div style={{ marginTop: "auto", display: "flex", alignItems: "center", gap: 8, paddingTop: 10, borderTop: "0.5px solid rgba(23,23,30,0.08)" }}>
          <div style={{ width: 26, height: 26, borderRadius: "50%", background: CORAL, color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700 }}>JF</div>
          <span style={{ fontSize: 11.5, color: "#6b6560" }}>Jordan Fisher</span>
        </div>
      </div>
      <div style={{ flex: 1, padding: 18, display: "grid", gap: 10, alignContent: "start" }}>
        <div style={{ height: 22, width: "40%", borderRadius: 6, background: "rgba(23,23,30,0.1)" }} />
        <div style={{ height: 90, borderRadius: 12, background: "rgba(255,255,255,0.8)", border: "1px solid rgba(23,23,30,0.06)" }} />
        <div style={{ height: 90, borderRadius: 12, background: "rgba(255,255,255,0.8)", border: "1px solid rgba(23,23,30,0.06)" }} />
      </div>
    </div>
  );
}

const NOTE_TONES: ("info" | "success" | "warning" | "danger" | "neutral")[] = ["info", "success", "warning", "danger", "neutral"];
const ALERT_KINDS: ("info" | "success" | "warning" | "danger")[] = ["info", "success", "warning", "danger"];

const SET1_ENTRIES: ComponentEntry[] = [
  {
    id: "s2-account-card",
    name: "AccountCard (canonical settings card)",
    category: "cards",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The settings-layer card used by nearly every account + business settings page: frosted white surface, a coral icon-chip + title + subtitle header with an optional right-aligned headerAction slot (where the Save button sits), fade-up on mount, and a headerless panel variant. The single most-reused settings building block across both clusters.",
    keywords: ["settings", "card", "account", "section", "header action", "save"],
    sources: [{ path: "components/account/chrome/AccountCard.tsx", note: "real component, mounted below" }],
    variants: [
      { id: "with-header", label: "With header + action", render: () => <div style={{ width: "100%", maxWidth: 440 }}><AccountCard title="Your details" subtitle="Name, email and phone" icon={<UserI size={17} weight="regular" />} headerAction={<Button variant="primary" size="sm" style={coralBtn}>Save</Button>}><p style={{ margin: 0, fontSize: 13.5, color: "var(--agent-text-muted,#9a8a7f)" }}>Card body content sits here.</p></AccountCard></div> },
      { id: "headerless", label: "Headerless panel", render: () => <div style={{ width: "100%", maxWidth: 440 }}><AccountCard><p style={{ margin: 0, fontSize: 13.5, color: "var(--agent-text-primary,#2d1810)" }}>A plain frosted panel with no header, body padding only.</p></AccountCard></div> },
    ],
    render: () => <div style={{ width: "100%", maxWidth: 440 }}><AccountCard title="Your details" subtitle="Name, email and phone" icon={<UserI size={17} weight="regular" />} headerAction={<Button variant="primary" size="sm" style={coralBtn}>Save</Button>}><p style={{ margin: 0, fontSize: 13.5, color: "var(--agent-text-muted,#9a8a7f)" }}>Card body content sits here.</p></AccountCard></div>,
  },
  {
    id: "s2-account-page-header",
    name: "AccountPageHeader (settings page header)",
    category: "toolbars",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The per-page settings header: page title + optional subtitle + an animated back-link (SettingsBackLink). Agency passes \"Back to Sales Progressor\"; business passes \"Back to progression\" via backLabel — a deliberate copy divergence captured, not normalised.",
    keywords: ["settings", "page header", "title", "back link", "account"],
    sources: [{ path: "components/account/chrome/AccountPageHeader.tsx", note: "real component" }],
    render: () => <div style={{ width: "100%", maxWidth: 480 }}><AccountPageHeader title="Profile" subtitle="Your personal details and how emails are signed" backLabel="Back to Sales Progressor" backHref="#" /></div>,
  },
  {
    id: "s2-settings-navs",
    name: "Settings navs — AccountLeftNav vs BusinessSettingsNav",
    category: "sidebars",
    status: "not-reviewed",
    conformance: "reimplementation",
    summary: "DUPLICATION PAIR (captured, not normalised). Both ride the shared AgentNavRail sliding-coral-spotlight, but are deliberately separate: AccountLeftNav (agency, role-filtered director/negotiator, hrefs → /agent/account/*) vs BusinessSettingsNav (business, owner-vs-member filtered, hrefs → /agent/settings/*, plus a back-link + Terms footer). Same model, different tab sets / hrefs / filtering.",
    keywords: ["nav", "sidebar", "settings", "agency", "business", "duplication", "rail"],
    sources: [
      { path: "components/account/chrome/AccountLeftNav.tsx", note: "agency, role-filtered" },
      { path: "components/account/chrome/BusinessSettingsNav.tsx", note: "business, owner/member-filtered" },
      { path: "components/layout/AgentNavRail.tsx", note: "shared rail primitive both use" },
    ],
    render: () => (
      <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
        <NavFrame label="AccountLeftNav (agency · director)"><AccountLeftNav role="director" /></NavFrame>
        <NavFrame label="BusinessSettingsNav (business · owner)"><BusinessSettingsNav isOwner /></NavFrame>
      </div>
    ),
  },
  {
    id: "s2-sidebar-user",
    name: "AccountSidebarUser (sidebar user chip)",
    category: "identity",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The signed-in user chip at the foot of the settings sidebar: avatar + name + role caption, opening a popover with Sign out (next-auth signOut). roleLabel overrides the caption (\"Business owner\" / \"Team member\").",
    keywords: ["user", "sidebar", "avatar", "sign out", "account", "chip"],
    sources: [{ path: "components/account/chrome/AccountSidebarUser.tsx", note: "real component" }],
    render: () => <div style={{ width: 232, background: "rgba(255,255,255,0.7)", border: "1px solid rgba(23,23,30,0.08)", borderRadius: 14, padding: 12 }}><AccountSidebarUser name="Jordan Fisher" role="director" image={null} /></div>,
  },
  {
    id: "s2-account-drawer",
    name: "AccountDrawer (settings slide-in)",
    category: "drawers",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The right slide-in panel used across settings for section editors + the manage-member flow: portal, backdrop, Escape-to-close, body-scroll lock, focus-in, with a coral SheetBandHeader. Mounts the REAL drawer (launch below).",
    keywords: ["drawer", "settings", "slide-in", "panel", "sheet", "account"],
    sources: [{ path: "components/account/chrome/AccountDrawer.tsx", note: "real component, launched" }],
    render: () => <Stage width={320}><LaunchAccountDrawer /></Stage>,
  },
  {
    id: "s2-section-master",
    name: "SectionMasterControl (bulk toggle header)",
    category: "toggles",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The card-header master control for a group of preference toggles: a popover preset (All on / All off / Custom) + a master LiquidToggle whose state reflects the group (all/none/mixed). Shown here wired to a live group of 6 toggle rows inside an AccountCard.",
    keywords: ["master", "toggle", "all on", "all off", "preferences", "notifications"],
    sources: [{ path: "components/account/chrome/SectionMasterControl.tsx", note: "real component, wired to live toggles" }],
    render: () => <SectionMasterDemo />,
  },
  {
    id: "s2-row-actions",
    name: "RowActionsMenu (row overflow menu)",
    category: "navigation",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The \"…\" per-row overflow menu (on the canonical Popover) used on team/member and template rows, with default and danger (red) item tones. The destructive-action affordance for list rows in settings.",
    keywords: ["overflow", "menu", "row", "actions", "kebab", "danger", "remove"],
    sources: [{ path: "components/account/chrome/RowActionsMenu.tsx", note: "real component" }],
    render: () => <Stage width={260}><div style={{ display: "flex", justifyContent: "center" }}><RowActionsMenu items={[{ label: "Edit", onClick: () => {} }, { label: "Resend invite", onClick: () => {} }, { label: "Remove", onClick: () => {}, danger: true }]} /></div></Stage>,
  },
  {
    id: "s2-team-member-row",
    name: "TeamMemberRow (settings list row)",
    category: "rows",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The shared list-row anatomy used by the team roster + pending invites: leading slot (avatar) / name + sub / trailing slot (badge, select, actions), with a hairline between rows and no border on the last.",
    keywords: ["row", "list", "team", "member", "roster", "settings"],
    sources: [{ path: "components/account/v2/TeamMemberRow.tsx", note: "real component" }],
    render: () => (
      <div style={{ width: "100%", maxWidth: 440, background: "#fff", border: "1px solid rgba(23,23,30,0.08)", borderRadius: 14, padding: "4px 14px" }}>
        <TeamMemberRow leading={<UserAvatar user={{ name: "Jordan Fisher", image: null }} size={34} />} name={<span style={{ fontSize: 13.5, fontWeight: 600, color: "#2d1810" }}>Jordan Fisher</span>} sub={<span style={{ fontSize: 12, color: "#9a948c" }}>Director</span>} trailing={<Pill tone="brand" size="sm" glass>Owner</Pill>} />
        <TeamMemberRow leading={<UserAvatar user={{ name: "Priya Shah", image: null }} size={34} />} name={<span style={{ fontSize: 13.5, fontWeight: 600, color: "#2d1810" }}>Priya Shah</span>} sub={<span style={{ fontSize: 12, color: "#9a948c" }}>Negotiator</span>} trailing={<RowActionsMenu items={[{ label: "Remove", onClick: () => {}, danger: true }]} />} last />
      </div>
    ),
  },
  {
    id: "s2-settings-note",
    name: "SettingsNote (inset notice)",
    category: "notifications",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The calm inset notice used across billing + chases + portal settings for cross-links and dunning/billing states: tone carried by the icon only (info / success / warning / danger / neutral), with an optional action slot. Not a loud banner — a quiet in-card aside.",
    keywords: ["note", "notice", "inset", "settings", "billing", "info", "warning"],
    sources: [{ path: "components/ui/SettingsNote.tsx", note: "real component" }],
    variants: NOTE_TONES.map((t) => ({ id: t, label: t, render: () => <div style={{ width: "100%", maxWidth: 440 }}><SettingsNote tone={t} title={`${t[0].toUpperCase()}${t.slice(1)} notice`} body="A short supporting line explaining the state or cross-linking to another setting." /></div> })),
    render: () => <div style={{ width: "100%", maxWidth: 440 }}><SettingsNote tone="info" title="Chasing is managed per sale" body="Set the default rhythm here; individual sales can override it." action={<Button variant="secondary" size="sm">Open chasing</Button>} /></div>,
  },
  {
    id: "s2-inline-alert",
    name: "InlineAlert (form inline alert)",
    category: "notifications",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The inline info / warning / danger / success alert used inside settings forms and modals (validation errors, email-change warnings, consent notes), with a leading glyph and an optional action slot.",
    keywords: ["alert", "inline", "validation", "error", "warning", "form"],
    sources: [{ path: "components/ui/InlineAlert.tsx", note: "real component" }],
    variants: ALERT_KINDS.map((k) => ({ id: k, label: k, render: () => <div style={{ width: "100%", maxWidth: 440 }}><InlineAlert kind={k}>This is an inline {k} alert shown inside a settings form.</InlineAlert></div> })),
    render: () => <div style={{ width: "100%", maxWidth: 440 }}><InlineAlert kind="danger">Enter a valid email address.</InlineAlert></div>,
  },
  {
    id: "s2-sheet-band-header",
    name: "SheetBandHeader (coral drawer/modal header)",
    category: "modals",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The canonical coral band header for settings drawers + sheets (SHEET_BAND_STYLE): kicker + title + subtitle + optional icon, white text on the coral-deep band. Used by AccountDrawer and the email-editor sheets.",
    keywords: ["sheet", "header", "drawer", "band", "coral", "modal"],
    sources: [{ path: "components/ui/SheetHeader.tsx", note: "real component (SheetBandHeader + SHEET_BAND_STYLE)" }],
    render: () => <div style={{ width: "100%", maxWidth: 440, borderRadius: 14, overflow: "hidden", border: "1px solid rgba(23,23,30,0.08)" }}><SheetBandHeader kicker="Settings" title="Edit teammate" subtitle="Jordan Fisher" icon={<UserI size={18} weight="regular" />} /></div>,
  },
  {
    id: "s2-account-shell",
    name: "AccountShell (settings layout shell)",
    category: "shells",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The settings layout shell for both clusters: iridescent backdrop, sticky 260px sidebar (logo top / nav middle / user chip bottom), off-canvas mobile drawer + hamburger topbar. variant=\"agency\"|\"business\" switches which nav mounts. Shown as a REPRESENTATION — the real shell needs a full-height route + session + role.",
    keywords: ["shell", "layout", "sidebar", "settings", "account", "chrome"],
    sources: [{ path: "components/account/chrome/AccountShell.tsx", note: "the real shell (representation here)" }],
    render: () => <AccountShellRepresentation />,
  },
];

// ── SET2 — profile & appearance ─────────────────────────────────────────────

const SIG_PREVIEW_HTML = `<table cellpadding="0" cellspacing="0" style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;"><tr><td style="padding-right:12px;border-right:2px solid #FF6B4A;"><div style="font-size:14px;font-weight:700;color:#2d1810;">Jordan Fisher</div><div style="font-size:12px;color:#6b6560;">Senior Negotiator</div></td><td style="padding-left:12px;"><div style="font-size:12px;color:#6b6560;line-height:1.5;">Example Estates<br>01234 567890<br>jordan@example-estates.co.uk</div></td></tr></table>`;

const sigInitial: SignatureInitial = {
  mode: "BASIC",
  imageUrl: null,
  customHtml: null,
  previewHtml: SIG_PREVIEW_HTML,
  missing: [],
  source: "other",
  signOff: "Kind regards",
};

const SET2_ENTRIES: ComponentEntry[] = [
  {
    id: "s2-profile-form",
    name: "ProfileFormPlain (personal details)",
    category: "forms",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The self-carded personal-details form (name / email / phone / job title / direct mobile + avatar upload with live preview), explicit Save in the card header on desktop and a sticky footer on mobile, dirty-state gating, min-name inline validation, and an email-change warning. SHARED across both clusters — the business variant passes roleLabel + hideRoleNote. Mounts the REAL component with fixture data.",
    keywords: ["profile", "form", "account", "avatar", "save", "dirty state", "validation"],
    sources: [{ path: "components/account/v2/ProfileFormPlain.tsx", note: "real component, fixture data (business variant: roleLabel/hideRoleNote)" }],
    render: () => <div style={{ width: "100%", maxWidth: 460 }}><ProfileFormPlain initialName="Jordan Fisher" initialEmail="jordan@example-estates.co.uk" initialPhone="01234 567890" initialJobTitle="Senior Negotiator" initialDirectMobile="07700 900123" initialImage={null} role="director" /></div>,
  },
  {
    id: "s2-email-signature",
    name: "EmailSignatureCard (signature + sign-off)",
    category: "forms",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The email-signature card (agency Profile only): three modes — BASIC (built from your details), IMAGE (upload/import an existing signature image), CUSTOM (paste your own HTML) — plus a sign-off (valediction) select, a live resolver preview, and a send-test action. Autosaves on change (idle / saving / saved). Mounts the REAL component in BASIC mode with a fixture preview.",
    keywords: ["signature", "email", "sign-off", "autosave", "basic", "image", "custom"],
    sources: [{ path: "components/account/v2/EmailSignatureCard.tsx", note: "real component; modes BASIC / IMAGE / CUSTOM" }],
    render: () => <div style={{ width: "100%", maxWidth: 460 }}><EmailSignatureCard initial={sigInitial} /></div>,
  },
  {
    id: "s2-writing-style",
    name: "WritingStyleCard (AI chase voice)",
    category: "cards",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The chase-voice profile card: shows the learned writing-style summary the AI uses when drafting chases, with a \"Reset my style\" inline confirm. SHARED across both clusters. Mounts the REAL component (idle; reset only fires on confirm).",
    keywords: ["writing style", "voice", "ai", "chase", "reset", "profile"],
    sources: [{ path: "components/account/v2/WritingStyleCard.tsx", note: "real component" }],
    render: () => <div style={{ width: "100%", maxWidth: 460 }}><WritingStyleCard profile="Warm but concise. Leads with the update, avoids jargon, signs off friendly. Prefers short paragraphs and a clear next step." builtAt={null} /></div>,
  },
  {
    id: "s2-danger-zone",
    name: "AccountDangerZonePlain (export + delete)",
    category: "destructive",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The account danger zone: a data-export row (blob download) and a red delete-account row that opens an email-type-to-confirm modal (destructive, signs out on delete). SHARED; the business copy says \"remove\". Mounts the REAL component (delete only fires behind the typed-email confirm).",
    keywords: ["danger zone", "delete", "remove", "export", "destructive", "confirm", "account"],
    sources: [{ path: "components/account/v2/AccountDangerZonePlain.tsx", note: "real component" }],
    render: () => <div style={{ width: "100%", maxWidth: 460 }}><AccountDangerZonePlain userEmail="jordan@example-estates.co.uk" /></div>,
  },
  {
    id: "s2-app-colour-studio",
    name: "AppColourStudio (your-app-colour designer)",
    category: "forms",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The app-appearance designer on Profile: pick a Look, then fine-tune gradient / border / depth with sliders + segmented controls, with a contrast guard and a light/dark live preview. SHARED. The live Profile wrapper (AppColourStudioLive) adds whole-surface recolour + persistence on top of this self-contained studio. Mounts the REAL studio with its default config.",
    keywords: ["appearance", "colour", "studio", "theme", "gradient", "preview", "sliders"],
    sources: [
      { path: "components/account/v2/AppColourStudio.tsx", note: "real self-contained designer, mounted" },
      { path: "components/account/v2/AppColourStudioLive.tsx", note: "the live Profile wrapper (recolour + save) around it" },
    ],
    render: () => <div style={{ width: "100%", maxWidth: 560 }}><AppColourStudio /></div>,
  },
  {
    id: "s2-appearance-legacy",
    name: "Appearance — BrandColorPicker + ThemePickerPlain (superseded)",
    category: "forms",
    status: "not-reviewed",
    conformance: "reimplementation",
    summary: "The earlier appearance controls, SUPERSEDED by AppColourStudio but still present in the library: BrandColorPicker (a single-hex brand colour that live-recolours the --agent-* tokens before save) and ThemePickerPlain (a branch-theme tile picker). Catalogued as a near-duplicate pair to compare against the newer studio — not a lifecycle decision.",
    keywords: ["appearance", "brand colour", "theme picker", "superseded", "legacy", "near-duplicate"],
    sources: [
      { path: "components/account/v2/BrandColorPicker.tsx", note: "single-hex brand colour (superseded)" },
      { path: "components/account/v2/ThemePickerPlain.tsx", note: "branch-theme tile picker (superseded)" },
    ],
    variants: [
      { id: "brand-color", label: "BrandColorPicker", render: () => <div style={{ width: "100%", maxWidth: 460 }}><BrandColorPicker initialColor="#FF6B4A" /></div> },
      { id: "theme-picker", label: "ThemePickerPlain", render: () => <div style={{ width: "100%", maxWidth: 460 }}><ThemePickerPlain currentTheme="sunset" currentMobileTheme="heritage" /></div> },
    ],
    render: () => <div style={{ width: "100%", maxWidth: 460 }}><BrandColorPicker initialColor="#FF6B4A" /></div>,
  },
];

// ── SET3 — security + notifications ─────────────────────────────────────────

const SILENCED_FIXTURE = [
  { id: "f1", propertyAddress: "1 Sample Street, Exampleton EX1 2AB", pausedAt: null, pausedByName: "Jordan Fisher" },
  { id: "f2", propertyAddress: "22 Fictional Road, Testbury TB3 4CD", pausedAt: null, pausedByName: "Priya Shah" },
];

const SET3_ENTRIES: ComponentEntry[] = [
  {
    id: "s2-change-password",
    name: "ChangePasswordCard",
    category: "forms",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The change-password card: current / new / confirm fields with inline validation (too-short, mismatch), Save in the card header, cleared on success. SHARED verbatim across both clusters (gate + backLabel aside). Mounts the REAL component.",
    keywords: ["password", "security", "change", "validation", "form"],
    sources: [{ path: "components/account/v2/ChangePasswordCard.tsx", note: "real component" }],
    render: () => <div style={{ width: "100%", maxWidth: 460 }}><ChangePasswordCard /></div>,
  },
  {
    id: "s2-two-factor",
    name: "TwoFactorCard (2FA / TOTP)",
    category: "forms",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The two-factor-auth card, a state machine: loading → off → enrolling (QR + secret) → backup (one-time codes) → on, plus disabling-with-password. Reads status on mount. SHARED verbatim. Mounts the REAL component (settles to its real state in /dev).",
    keywords: ["2fa", "two factor", "totp", "security", "qr", "backup codes"],
    sources: [{ path: "components/account/v2/TwoFactorCard.tsx", note: "real component; modes loading/off/enrolling/backup/on/disabling" }],
    render: () => <div style={{ width: "100%", maxWidth: 460 }}><TwoFactorCard /></div>,
  },
  {
    id: "s2-sessions",
    name: "SessionsCard (sign out everywhere)",
    category: "forms",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The sessions card: a \"Sign out of all devices\" action with an inline confirm (bumps sessionVersion, then signs out). SHARED verbatim. States confirm / busy / error. Mounts the REAL component.",
    keywords: ["sessions", "sign out", "devices", "security", "confirm"],
    sources: [{ path: "components/account/v2/SessionsCard.tsx", note: "real component" }],
    render: () => <div style={{ width: "100%", maxWidth: 460 }}><SessionsCard /></div>,
  },
  {
    id: "s2-email-notifications",
    name: "EmailNotificationsSectionPlain",
    category: "toggles",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The email-notifications preference section: six toggle rows (morning digest, weekly brief, client confirmations, chain updates, appointment reminders, retention emails) under a SectionMasterControl header (All on / off / Custom), optimistic flip with revert-on-error. SHARED (file-scoping diverges by cluster). Mounts the REAL component seeded with the default prefs.",
    keywords: ["notifications", "email", "toggles", "preferences", "master", "optimistic"],
    sources: [{ path: "components/account/v2/EmailNotificationsSectionPlain.tsx", note: "real component, DEFAULT_NOTIFICATION_PREFS" }],
    render: () => <div style={{ width: "100%", maxWidth: 480 }}><EmailNotificationsSectionPlain initialPrefs={DEFAULT_NOTIFICATION_PREFS} /></div>,
  },
  {
    id: "s2-mobile-push",
    name: "MobilePushSection (push notifications)",
    category: "toggles",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The mobile-push section: 7 per-event toggles, a subscribed-devices list (with Revoke), and an \"Enable on this device\" flow (permission → service-worker → subscribe) with an iOS-PWA walkthrough. States idle / asking / done / denied / blocked / unsupported / unavailable / error (feature-detected). Mounts the REAL component with no devices (the enable-on-this-device state).",
    keywords: ["push", "mobile", "notifications", "service worker", "ios", "pwa", "devices"],
    sources: [{ path: "components/agent/settings/MobilePushSection.tsx", note: "real component, empty device list" }],
    render: () => <div style={{ width: "100%", maxWidth: 480 }}><MobilePushSection initialPrefs={DEFAULT_NOTIFICATION_PREFS} initialDevices={[]} /></div>,
  },
  {
    id: "s2-silenced-files",
    name: "SilencedFilesSectionPlain (paused files)",
    category: "rows",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The read-only \"Paused files\" roster on Notifications: a row per silenced sale (address + who paused it + link to the file), with an empty state when none. Renders purely from props. SHARED. Mounts the REAL component (populated + empty variants).",
    keywords: ["silenced", "paused", "files", "notifications", "roster", "empty state"],
    sources: [{ path: "components/account/v2/SilencedFilesSectionPlain.tsx", note: "real component" }],
    variants: [
      { id: "populated", label: "Populated", render: () => <div style={{ width: "100%", maxWidth: 480 }}><SilencedFilesSectionPlain initialSilenced={SILENCED_FIXTURE} /></div> },
      { id: "empty", label: "Empty", render: () => <div style={{ width: "100%", maxWidth: 480 }}><SilencedFilesSectionPlain initialSilenced={[]} /></div> },
    ],
    render: () => <div style={{ width: "100%", maxWidth: 480 }}><SilencedFilesSectionPlain initialSilenced={SILENCED_FIXTURE} /></div>,
  },
];

// ── SET4 — billing fork (agency v2 set + business set) ──────────────────────

const INVOICE_ROWS = [
  { id: "r1", monthLabel: "November 2026", status: "issued" as const, totalPence: 14900 },
  { id: "r2", monthLabel: "October 2026", status: "paid" as const, totalPence: 9900 },
  { id: "r3", monthLabel: "September 2026", status: "failed" as const, totalPence: 9900 },
  { id: "r4", monthLabel: "August 2026", status: "void" as const, totalPence: 0 },
];

/** Shared representation frame for a Stripe / async-server billing piece. */
function ReprNote({ children }: { children: ReactNode }) {
  return <p style={{ margin: "10px 2px 0", fontSize: 11.5, lineHeight: 1.5, color: "var(--agent-text-muted,#9a8a7f)" }}>{children}</p>;
}

function AgencyPaymentMethodRepr() {
  return (
    <div style={{ width: "100%", maxWidth: 460 }}>
      <AccountCard title="Payment method" subtitle="Card on file for monthly invoices" icon={<CreditCardI size={17} weight="regular" />}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "12px 14px", border: "1px solid rgba(23,23,30,0.1)", borderRadius: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ width: 40, height: 26, borderRadius: 5, background: "linear-gradient(135deg,#1a1f36,#2b3660)", display: "inline-flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: 9, fontWeight: 700, letterSpacing: 0.5 }}>VISA</div>
            <div style={{ display: "flex", flexDirection: "column" }}><span style={{ fontSize: 13.5, fontWeight: 600, color: "#2d1810" }}>Visa ending 4242</span><span style={{ fontSize: 12, color: "#9a948c" }}>Expires 09 / 28</span></div>
          </div>
          <Button variant="secondary" size="sm">Update card</Button>
        </div>
      </AccountCard>
      <ReprNote>Representation — the real <b>PaymentMethodPlain</b> mounts Stripe Elements (<code>CardCaptureForm</code>) and reads the saved card + publishable key; it can&apos;t mount without Stripe context. States: card_on_file / add_card / pending.</ReprNote>
    </div>
  );
}

const SET4_ENTRIES: ComponentEntry[] = [
  {
    id: "s2-billing-metrics",
    name: "MetricsStrip (agency billing · usage)",
    category: "tables",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "AGENCY BILLING FORK. The thin four-figure count-up usage row at the top of the agency billing hub (this-month spend, exchanges, lifetime billed, trial savings). Pure, props-driven. Mounts the REAL component with fixture figures.",
    keywords: ["billing", "usage", "metrics", "agency", "count-up", "stat"],
    sources: [{ path: "components/billing/v2/MetricsStrip.tsx", note: "real component" }],
    render: () => <div style={{ width: "100%", maxWidth: 560 }}><MetricsStrip thisMonthPence={14900} exchangesThisMonth={3} inHouseThisMonth={2} outsourcedThisMonth={1} savedViaTrialLifetimePence={59700} trialExchangeCountLifetime={6} billedLifetimePence={248500} invoiceCount={14} /></div>,
  },
  {
    id: "s2-billing-invoice-hero",
    name: "BuildingInvoiceHero (agency billing · running invoice)",
    category: "cards",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "AGENCY BILLING FORK. The running-invoice centrepiece of the agency billing hub: a line per exchange with its service label + fee, a liveness stamp, subtotal and credits. Variants normal / trial / credit. Mounts the REAL component with fixture lines.",
    keywords: ["billing", "invoice", "hero", "agency", "running", "exchange"],
    sources: [{ path: "components/billing/v2/BuildingInvoiceHero.tsx", note: "real component" }],
    variants: (["normal", "trial", "credit"] as const).map((v) => ({ id: v, label: v, render: () => <div style={{ width: "100%", maxWidth: 520 }}><BuildingInvoiceHero periodLabel="November 2026" lines={[{ transactionId: "demo-tx", exchangedAt: new Date(2026, 10, 20), address: "1 Sample Street, Exampleton", serviceLabel: "Self-progressed", serviceSub: "Exchange fee", totalPence: v === "credit" ? 0 : 5000, variant: v }]} subtotalPence={v === "credit" ? 0 : 5000} creditsAppliedPence={v === "credit" ? 5000 : 0} totalPence={v === "credit" ? 0 : 5000} /></div> })),
    render: () => <div style={{ width: "100%", maxWidth: 520 }}><BuildingInvoiceHero periodLabel="November 2026" lines={[{ transactionId: "demo-tx", exchangedAt: new Date(2026, 10, 20), address: "1 Sample Street, Exampleton", serviceLabel: "Self-progressed", serviceSub: "Exchange fee", totalPence: 5000, variant: "normal" }]} subtotalPence={5000} creditsAppliedPence={0} totalPence={5000} /></div>,
  },
  {
    id: "s2-billing-history",
    name: "InvoiceHistoryLines (agency billing · history)",
    category: "rows",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "AGENCY BILLING FORK. Past-invoice hairline rows with a status pill (paid / issued / failed / void) and a PDF link. Pure, props-driven. Mounts the REAL component with one row per status.",
    keywords: ["billing", "invoice", "history", "agency", "status", "pdf"],
    sources: [{ path: "components/billing/v2/InvoiceHistoryLines.tsx", note: "real component" }],
    render: () => <div style={{ width: "100%", maxWidth: 480 }}><InvoiceHistoryLines rows={INVOICE_ROWS} /></div>,
  },
  {
    id: "s2-billing-plan-terms",
    name: "PlanTermsCollapsed (agency billing · plan + terms)",
    category: "cards",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "AGENCY BILLING FORK. The plan-summary columns + an agreed-terms accordion (version tag, acknowledged date). Mounts the REAL component with no agreement yet (agreed=null) — the pre-acknowledgement state.",
    keywords: ["billing", "plan", "terms", "agency", "accordion", "acknowledged"],
    sources: [{ path: "components/billing/v2/PlanTermsCollapsed.tsx", note: "real component (agreed=null)" }],
    render: () => <div style={{ width: "100%", maxWidth: 520 }}><PlanTermsCollapsed agreed={null} /></div>,
  },
  {
    id: "s2-billing-payment-block",
    name: "PaymentBlockBanner (agency billing · failed payment)",
    category: "notifications",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "AGENCY BILLING FORK. The failed-payment warning / account-blocked banner shown above the billing hub when a charge fails. An async SERVER component that reads live payment-block state, so shown here as a representation of its warning + blocked states.",
    keywords: ["billing", "payment", "failed", "blocked", "banner", "agency", "dunning"],
    sources: [{ path: "components/billing/PaymentBlockBanner.tsx", note: "async server component (representation)" }],
    render: () => (
      <div style={{ width: "100%", maxWidth: 520 }}>
        <SettingsNote tone="danger" title="A payment has failed" body="We couldn't take your last invoice. Update your card to keep your account active." action={<Button variant="primary" size="sm" style={coralBtn}>Update card</Button>} />
        <ReprNote>Representation — the real banner is an async server component reading live payment-block state; it renders a warning tier (above) and, after repeated failures, a harder account-blocked tier.</ReprNote>
      </div>
    ),
  },
  {
    id: "s2-agency-payment-method",
    name: "PaymentMethodPlain (agency billing · card on file)",
    category: "forms",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "AGENCY BILLING FORK. The agency card-on-file / add-card control (Stripe Elements). States card_on_file / add_card / pending. Shown as a representation because it needs Stripe context + publishable key to mount.",
    keywords: ["billing", "payment method", "card", "stripe", "agency"],
    sources: [
      { path: "components/billing/v2/PaymentMethodPlain.tsx", note: "real component (Stripe)" },
      { path: "components/billing/CardCaptureForm.tsx", note: "Stripe Elements card form" },
    ],
    render: () => <AgencyPaymentMethodRepr />,
  },
  {
    id: "s2-biz-billing-plan",
    name: "Business billing — subscription plan (business fork)",
    category: "cards",
    status: "not-reviewed",
    conformance: "reimplementation",
    summary: "BUSINESS BILLING FORK (what the external progression business pays TSP). Entirely separate from the agency usage hub: a subscription plan breakdown — base £59/mo + £39/mo per seat + £5 per sale — with a pro-rated first-charge preview and dunning / cancel notices via SettingsNote. Shown as a representation (reads live Stripe + billing summary).",
    keywords: ["billing", "business", "subscription", "plan", "seat", "stripe", "fork"],
    sources: [{ path: "app/(business-settings)/agent/settings/billing/page.tsx", note: "inline billing block (representation)" }],
    render: () => (
      <div style={{ width: "100%", maxWidth: 460 }}>
        <AccountCard title="Your plan" subtitle="What you pay Sales Progressor" icon={<BuildingsI size={17} weight="regular" />}>
          <div style={{ display: "grid", gap: 9 }}>
            {[["Base subscription", "£59 / mo"], ["Team seats (2 × £39)", "£78 / mo"], ["Per completed sale", "£5 / sale"]].map(([k, v]) => (
              <div key={k} style={{ display: "flex", justifyContent: "space-between", fontSize: 13.5 }}><span style={{ color: "#46433f" }}>{k}</span><span style={{ fontWeight: 600, color: "#2d1810" }}>{v}</span></div>
            ))}
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14, fontWeight: 700, color: "#2d1810", paddingTop: 9, borderTop: "0.5px solid rgba(23,23,30,0.1)" }}><span>Total due this month</span><span>£137</span></div>
          </div>
        </AccountCard>
        <div style={{ marginTop: 10 }}><SettingsNote tone="info" title="First charge is pro-rated" body="You'll be billed for the remainder of this month, then monthly from the 1st." /></div>
        <ReprNote>Representation — the real page reads the live Stripe subscription + billing summary. Compare against the agency usage/invoice hub (a completely separate component set).</ReprNote>
      </div>
    ),
  },
  {
    id: "s2-biz-payment-method",
    name: "BusinessPaymentMethod + CancelPlanButton (business fork)",
    category: "forms",
    status: "not-reviewed",
    conformance: "reimplementation",
    summary: "BUSINESS BILLING FORK. The business card-on-file + dunning / update-card flow (BusinessPaymentMethod → BusinessCardCapture → Stripe CardCaptureForm), and the destructive CancelPlanButton (quiet \"Cancel plan\" → inline danger confirm; flips to \"Keep my plan\" once scheduled-to-cancel). CancelPlanButton mounts REAL (both states); the Stripe payment method is a representation.",
    keywords: ["billing", "business", "payment", "cancel", "stripe", "dunning", "destructive", "fork"],
    sources: [
      { path: "components/progression/BusinessPaymentMethod.tsx", note: "Stripe (representation)" },
      { path: "components/progression/CancelPlanButton.tsx", note: "real component, both states" },
    ],
    variants: [
      { id: "cancel-active", label: "CancelPlanButton · active", render: () => <Stage width={320}><CancelPlanButton scheduledToCancel={false} /></Stage> },
      { id: "cancel-scheduled", label: "CancelPlanButton · scheduled", render: () => <Stage width={320}><CancelPlanButton scheduledToCancel /></Stage> },
      { id: "payment", label: "BusinessPaymentMethod (repr)", render: () => <AgencyPaymentMethodRepr /> },
    ],
    render: () => <Stage width={320}><CancelPlanButton scheduledToCancel={false} /></Stage>,
  },
];

// ── SET5 — team fork (agency set + business) ────────────────────────────────

const TEAM_DIRECTORS = [
  { id: "d1", name: "Jordan Fisher", email: "jordan@example-estates.co.uk", role: "director", canViewAllFiles: true, image: null, jobTitle: "Director" },
];
const TEAM_NEGOTIATORS = [
  { id: "n1", name: "Priya Shah", email: "priya@example-estates.co.uk", role: "negotiator", canViewAllFiles: false, image: null, jobTitle: "Senior Negotiator" },
  { id: "n2", name: "Sam Okafor", email: "sam@example-estates.co.uk", role: "negotiator", canViewAllFiles: true, image: null, jobTitle: "Negotiator" },
];
const TEAM_PENDING = [
  { id: "p1", name: "Alex Rivera", email: "alex@example-estates.co.uk", role: "negotiator" as const, expiresAt: "2026-12-10", createdAt: "2026-11-20" },
];
const JOIN_REQUESTS = [
  { id: "j1", requesterName: "Dana Lee", requesterEmail: "dana@example-estates.co.uk", requestedRole: "negotiator" as const, createdAt: "2026-11-22" },
];
const BUSINESS_TEAM: BusinessTeamMember[] = [
  { id: "o1", name: "Morgan Ellis", email: "morgan@progress-co.uk", role: "owner", canViewAllFiles: true, isYou: true, pending: false, removed: false, image: null, imageFocusX: 50, imageFocusY: 50 },
  { id: "pr1", name: "Taylor Brooks", email: "taylor@progress-co.uk", role: "progressor", canViewAllFiles: false, isYou: false, pending: false, removed: false, image: null, imageFocusX: 50, imageFocusY: 50 },
  { id: "pr2", name: "Jamie Cole", email: "jamie@progress-co.uk", role: "progressor", canViewAllFiles: false, isYou: false, pending: true, removed: false, image: null, imageFocusX: 50, imageFocusY: 50 },
];

function TeamManagementRepr() {
  return (
    <div style={{ width: "100%", maxWidth: 520 }}>
      <AccountCard title="Your team" subtitle="Directors and negotiators in your agency" icon={<UsersThree size={17} weight="regular" />} headerAction={<Button variant="primary" size="sm" style={coralBtn}>Invite teammate</Button>}>
        <TeamListViewPlain directors={TEAM_DIRECTORS} negotiators={TEAM_NEGOTIATORS} pendingInvitations={TEAM_PENDING} currentUserId="d1" />
      </AccountCard>
      <ReprNote>Representation of the orchestrator — the real <b>TeamManagementPlain</b> fetches <code>/api/agent/team</code> on mount and owns the invite form + optimistic add/remove + confirm prompts; its roster body is the real <b>TeamListViewPlain</b> (mounted above with fixtures).</ReprNote>
    </div>
  );
}

const SET5_ENTRIES: ComponentEntry[] = [
  {
    id: "s2-agency-name",
    name: "AgencyNameForm (agency identity)",
    category: "forms",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "AGENCY TEAM FORK. The agency identity card on the Team tab: logo upload / remove + agency name, Save in the header, inline error, container-query header reflow. Mounts the REAL component with fixture values.",
    keywords: ["agency", "name", "logo", "identity", "team", "upload"],
    sources: [{ path: "components/account/v2/AgencyNameForm.tsx", note: "real component" }],
    render: () => <div style={{ width: "100%", maxWidth: 460 }}><AgencyNameForm initialName="Example Estates" initialLogoUrl={null} initialTileColor="#FF6B4A" /></div>,
  },
  {
    id: "s2-team-list",
    name: "TeamListViewPlain (agency roster)",
    category: "rows",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "AGENCY TEAM FORK. The roster: director + negotiator rows (avatar, name, role badge, a file-access All/Own select, a per-row actions menu) plus pending-invite rows. readOnly drops the controls for a negotiator viewing their own team. Mounts the REAL component with fixtures (management view).",
    keywords: ["team", "roster", "members", "file access", "pending", "agency"],
    sources: [{ path: "components/account/v2/TeamListViewPlain.tsx", note: "real component" }],
    render: () => <div style={{ width: "100%", maxWidth: 520 }}><TeamListViewPlain directors={TEAM_DIRECTORS} negotiators={TEAM_NEGOTIATORS} pendingInvitations={TEAM_PENDING} currentUserId="d1" /></div>,
  },
  {
    id: "s2-team-management",
    name: "TeamManagementPlain (agency team orchestrator)",
    category: "forms",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "AGENCY TEAM FORK. The roster orchestrator: fetches the team on mount, owns the invite form (role select), remove / reinstate, file-access toggle and confirm prompts, wrapping TeamListViewPlain. Shown as a representation (fetch-on-mount) with the real roster body mounted inside.",
    keywords: ["team", "management", "invite", "roster", "orchestrator", "agency"],
    sources: [{ path: "components/account/v2/TeamManagementPlain.tsx", note: "fetch-on-mount orchestrator (representation)" }],
    render: () => <TeamManagementRepr />,
  },
  {
    id: "s2-join-requests",
    name: "JoinRequestsPlain (domain join requests)",
    category: "rows",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "AGENCY TEAM FORK. Domain join-requests: a row per request with a role select and approve / reject actions (busy / error). A permission-approval control. Mounts the REAL component with a fixture request.",
    keywords: ["team", "join requests", "approve", "reject", "permission", "agency"],
    sources: [{ path: "components/account/v2/JoinRequestsPlain.tsx", note: "real component" }],
    render: () => <div style={{ width: "100%", maxWidth: 480 }}><JoinRequestsPlain requests={JOIN_REQUESTS} /></div>,
  },
  {
    id: "s2-invite-director",
    name: "InviteDirectorPlain (negotiator → invite director)",
    category: "forms",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "AGENCY TEAM FORK. The negotiator's \"invite your director\" card: three states — no invite (form), active invite (card + resend), expired (banner + re-invite). Mounts the REAL component (form state + active-invite variant).",
    keywords: ["invite", "director", "negotiator", "team", "resend", "expired"],
    sources: [{ path: "components/account/v2/InviteDirectorPlain.tsx", note: "real component" }],
    variants: [
      { id: "form", label: "No invite (form)", render: () => <div style={{ width: "100%", maxWidth: 460 }}><InviteDirectorPlain latestInvitation={null} /></div> },
      { id: "active", label: "Active invite", render: () => <div style={{ width: "100%", maxWidth: 460 }}><InviteDirectorPlain latestInvitation={{ id: "i1", directorName: "Jordan Fisher", directorEmail: "jordan@example-estates.co.uk", expiresAt: "2026-12-10", acceptedAt: null, createdAt: "2026-11-20" }} /></div> },
    ],
    render: () => <div style={{ width: "100%", maxWidth: 460 }}><InviteDirectorPlain latestInvitation={null} /></div>,
  },
  {
    id: "s2-member-drawer",
    name: "MemberManageDrawer (manage member)",
    category: "drawers",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "AGENCY TEAM FORK. The director's \"manage member\" drawer (rides AccountDrawer): photo upload + name / job title / direct mobile, with the email field locked. Shown as a representation (it PATCHes member details + needs the member record).",
    keywords: ["team", "member", "drawer", "manage", "edit", "agency"],
    sources: [{ path: "components/account/v2/MemberManageDrawer.tsx", note: "rides AccountDrawer, PATCH (representation)" }],
    render: () => (
      <div style={{ width: "100%", maxWidth: 460 }}>
        <div style={{ borderRadius: 14, overflow: "hidden", border: "1px solid rgba(23,23,30,0.08)" }}>
          <SheetBandHeader kicker="Team" title="Manage teammate" subtitle="Priya Shah" icon={<UserI size={18} weight="regular" />} />
          <div style={{ padding: 16, display: "grid", gap: 12, background: "#fff" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}><UserAvatar user={{ name: "Priya Shah", image: null }} size={48} /><Button variant="secondary" size="sm">Change photo</Button></div>
            <LabelInput label="Full name" value="Priya Shah" onChange={() => {}} />
            <LabelInput label="Job title" value="Senior Negotiator" onChange={() => {}} />
            <LabelInput label="Email (locked)" value="priya@example-estates.co.uk" onChange={() => {}} locked />
          </div>
        </div>
        <ReprNote>Representation — the real MemberManageDrawer slides in via AccountDrawer and PATCHes the member; the email field is locked.</ReprNote>
      </div>
    ),
  },
  {
    id: "s2-business-team",
    name: "BusinessTeamView (business team · fork)",
    category: "forms",
    status: "not-reviewed",
    conformance: "reimplementation",
    summary: "BUSINESS TEAM FORK — an entirely separate implementation from the agency roster. Owner-only: an invite form, member rows with an Own-files / All-sales segmented toggle (owner locked to All), remove / cancel-invite / reinstate / resend with inline confirm, a pending-invite pill, a removed-members section, and an \"Invite teammate\" confirm modal naming the +£39/mo seat. Mounts the REAL component with a fixture team (owner + progressors + pending).",
    keywords: ["team", "business", "owner", "progressor", "seat", "invite", "fork", "segmented"],
    sources: [{ path: "components/progression/BusinessTeamView.tsx", note: "real component, fixture team" }],
    render: () => <div style={{ width: "100%", maxWidth: 560 }}><BusinessTeamView team={BUSINESS_TEAM} /></div>,
  },
];

// ── SET6 — business identity (business-only) + chasing ──────────────────────

const SET6_ENTRIES: ComponentEntry[] = [
  {
    id: "s2-business-identity",
    name: "BusinessIdentityForm (business-only)",
    category: "forms",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "BUSINESS-ONLY (no agency equivalent). The business identity card: business name + short-name, with dirty-state Save gating, min-length validation and title-case on blur. Mounts the REAL component.",
    keywords: ["business", "identity", "name", "form", "progression"],
    sources: [{ path: "components/progression/BusinessIdentityForm.tsx", note: "real component" }],
    render: () => <div style={{ width: "100%", maxWidth: 460 }}><BusinessIdentityForm initialName="Progress & Co" initialShortName="Progress" /></div>,
  },
  {
    id: "s2-business-vat",
    name: "BusinessVatForm (business-only)",
    category: "forms",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "BUSINESS-ONLY. The VAT card: a \"VAT registered\" checkbox that reveals (animated grid-rows) the VAT number + rate% fields; dirty / invalid gating; the helper copy swaps with state. Mounts the REAL component (registered variant shows the revealed fields).",
    keywords: ["business", "vat", "tax", "reveal", "form", "progression"],
    sources: [{ path: "components/progression/BusinessVatForm.tsx", note: "real component" }],
    variants: [
      { id: "registered", label: "VAT registered", render: () => <div style={{ width: "100%", maxWidth: 460 }}><BusinessVatForm initialRegistered initialVatNumber="GB123456789" initialRatePercent="20" /></div> },
      { id: "not-registered", label: "Not registered", render: () => <div style={{ width: "100%", maxWidth: 460 }}><BusinessVatForm initialRegistered={false} initialVatNumber="" initialRatePercent="20" /></div> },
    ],
    render: () => <div style={{ width: "100%", maxWidth: 460 }}><BusinessVatForm initialRegistered initialVatNumber="GB123456789" initialRatePercent="20" /></div>,
  },
  {
    id: "s2-business-billing-point",
    name: "BusinessBillingPointForm (business-only)",
    category: "toggles",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "BUSINESS-ONLY. The billing-point picker: two coral-fill option cards with a tick (the canonical option-select) choosing whether the business bills its agency clients at exchange or at completion, with dirty-state Save. Mounts the REAL component.",
    keywords: ["business", "billing point", "exchange", "completion", "option", "progression"],
    sources: [{ path: "components/progression/BusinessBillingPointForm.tsx", note: "real component" }],
    render: () => <div style={{ width: "100%", maxWidth: 460 }}><BusinessBillingPointForm initialBillAtCompletion={false} /></div>,
  },
  {
    id: "s2-agency-chase-grid",
    name: "AgencyChaseGrid (agency · what to chase)",
    category: "toggles",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The agency \"what to chase\" control: an on/off grid (client / solicitor / enquiries / weekly / chain, plus the agency-only step-confirmation email master). Renders from props. Mounts the REAL component seeded with the default chase prefs. Compare with the business counterpart (BusinessAutomationForm).",
    keywords: ["chase", "automation", "agency", "grid", "toggles"],
    sources: [{ path: "components/automation/AgencyChaseGrid.tsx", note: "real component, DEFAULT_CHASE_PREFS" }],
    render: () => <div style={{ width: "100%", maxWidth: 480 }}><AgencyChaseGrid initial={{ ...DEFAULT_CHASE_PREFS, stepConfirm: true }} /></div>,
  },
  {
    id: "s2-business-automation",
    name: "BusinessAutomationForm (business · what to chase)",
    category: "toggles",
    status: "not-reviewed",
    conformance: "reimplementation",
    summary: "The business \"Chases & automation\" card: the 5 chase toggles PLUS an auto-send-chain-invites toggle, with dirty-state Save. The business counterpart to AgencyChaseGrid (capture the divergence). Mounts the REAL component.",
    keywords: ["chase", "automation", "business", "chain invites", "toggles"],
    sources: [{ path: "components/progression/BusinessAutomationForm.tsx", note: "real component" }],
    render: () => <div style={{ width: "100%", maxWidth: 480 }}><BusinessAutomationForm initial={{ ...DEFAULT_CHASE_PREFS, autoChainInvites: true }} /></div>,
  },
  {
    id: "s2-automation-cadence",
    name: "AutomationSettingsForm (per-milestone cadence)",
    category: "forms",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The per-milestone chase-cadence editor shared by both clusters (scope agency|business): three rhythm RadioCards, a global \"hand back after N chases\" number stepper, and per-milestone grace / repeat / escalate controls with an animated pulse calendar (CadenceCalendar). Mounts the REAL component (rhythm + hand-back controls; empty rule set).",
    keywords: ["cadence", "chase", "milestone", "rhythm", "escalate", "calendar", "automation"],
    sources: [
      { path: "components/automation/AutomationSettingsForm.tsx", note: "real component, scope=agency" },
      { path: "components/automation/CadenceCalendar.tsx", note: "the pulse-schedule visual inside it" },
    ],
    render: () => <div style={{ width: "100%", maxWidth: 560 }}><AutomationSettingsForm initialChaseEmailsEnabled initialRules={[]} initialEscalateAfter={2} scope="agency" showMasterToggle /></div>,
  },
];

// ── SET7 — client portal + welcome call + CRM ───────────────────────────────

const PORTAL_TOGGLES = [
  { k: "Key dates", d: "Target exchange and completion dates" },
  { k: "Costs", d: "The fees and payments breakdown" },
  { k: "Progress", d: "The overall progress percentage" },
  { k: "Welcome sheet", d: "A first-visit explainer for the portal" },
];

function ClientPortalSettingsRepr() {
  return (
    <div style={{ width: "100%", maxWidth: 480 }}>
      <AccountCard title="What clients see" subtitle="Toggle each section of the client portal" icon={<UserI size={17} weight="regular" />}>
        <div style={{ display: "grid" }}>
          {PORTAL_TOGGLES.map((r, i) => (
            <div key={r.k} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "12px 0", borderTop: i === 0 ? "none" : "0.5px solid rgba(23,23,30,0.08)" }}>
              <div style={{ display: "flex", flexDirection: "column" }}>
                <span style={{ fontSize: 13.5, fontWeight: 600, color: "#2d1810" }}>{r.k}</span>
                <span style={{ fontSize: 12, color: "#9a948c" }}>{r.d}</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ width: 54, height: 36, borderRadius: 7, background: "linear-gradient(135deg,#f0ebe6,#e7eef3)", border: "1px solid rgba(23,23,30,0.08)" }} aria-hidden title="live portal preview" />
                <LiquidToggle checked={i !== 3} onChange={() => {}} />
              </div>
            </div>
          ))}
        </div>
      </AccountCard>
      <ReprNote>Representation — the real <b>ClientPortalSettings</b> renders a LIVE embedded portal-component preview beside each toggle (PortalKeyDatesCard / PortalCostsCard / PortalProgressHeader / PortalWelcomeSheet with example data), mounting the portal provider stack; the agency vs business variants differ only in the save action.</ReprNote>
    </div>
  );
}

const SET7_ENTRIES: ComponentEntry[] = [
  {
    id: "s2-client-portal-settings",
    name: "ClientPortalSettings (what clients see)",
    category: "toggles",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The \"what clients see\" preference card: four toggles (key dates / costs / progress / welcome sheet), each paired with a LIVE embedded preview of that portal section, optimistic save with revert. SHARED (agency vs business differ only in the save action). Shown as a representation because it mounts the real portal-preview provider stack.",
    keywords: ["client portal", "toggles", "preview", "preferences", "what clients see"],
    sources: [{ path: "components/account/client-portal/ClientPortalSettings.tsx", note: "mounts live portal previews (representation)" }],
    render: () => <ClientPortalSettingsRepr />,
  },
  {
    id: "s2-invite-controls",
    name: "Invite controls — AutoInviteToggle vs BusinessInviteMode",
    category: "toggles",
    status: "not-reviewed",
    conformance: "reimplementation",
    summary: "DUPLICATION PAIR. The portal invite-on-add control diverges by cluster: agency AutoInviteToggle (a single boolean toggle, optimistic) vs business BusinessInviteMode (a 3-way choice — auto / agent-only / manual — with autosave + a transient \"Saved\" flash). Both mount REAL.",
    keywords: ["invite", "portal", "toggle", "auto", "manual", "agency", "business", "duplication"],
    sources: [
      { path: "components/account/client-portal/AutoInviteToggle.tsx", note: "agency boolean toggle" },
      { path: "components/account/client-portal/BusinessInviteMode.tsx", note: "business 3-way choice" },
    ],
    variants: [
      { id: "auto-invite", label: "AutoInviteToggle (agency)", render: () => <div style={{ width: "100%", maxWidth: 460 }}><AutoInviteToggle initial /></div> },
      { id: "invite-mode", label: "BusinessInviteMode (business)", render: () => <div style={{ width: "100%", maxWidth: 460 }}><BusinessInviteMode initial="auto" /></div> },
    ],
    render: () => <div style={{ width: "100%", maxWidth: 460 }}><AutoInviteToggle initial /></div>,
  },
  {
    id: "s2-ai-explainer",
    name: "AI explainer — toggle + try-it",
    category: "toggles",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The AI-explainer controls on the agency client-portal page: AiExplainerToggle (turn the AI email-explainer on/off) and AiExplainerTryIt (paste an email to see the explanation it would add). Both mount REAL (the try-it only posts on submit).",
    keywords: ["ai", "explainer", "email", "toggle", "try it", "portal"],
    sources: [
      { path: "components/account/client-portal/AiExplainerToggle.tsx", note: "real toggle" },
      { path: "components/account/client-portal/AiExplainerTryIt.tsx", note: "real try-it box" },
    ],
    variants: [
      { id: "toggle", label: "AiExplainerToggle", render: () => <div style={{ width: "100%", maxWidth: 460 }}><AiExplainerToggle initial /></div> },
      { id: "try-it", label: "AiExplainerTryIt", render: () => <div style={{ width: "100%", maxWidth: 460 }}><AiExplainerTryIt /></div> },
    ],
    render: () => <div style={{ width: "100%", maxWidth: 460 }}><AiExplainerToggle initial /></div>,
  },
  {
    id: "s2-portal-links",
    name: "PreviewPortalLink + AgentDemoLink",
    category: "buttons",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The portal link controls: PreviewPortalLink (open / copy / regenerate an example-portal link; variant agency|business picks the server action) and the business-only AgentDemoLink (open / copy a live agent-demo link). Both mount REAL.",
    keywords: ["portal", "link", "preview", "demo", "copy", "regenerate"],
    sources: [
      { path: "components/account/client-portal/PreviewPortalLink.tsx", note: "real, variant agency|business" },
      { path: "components/account/client-portal/AgentDemoLink.tsx", note: "real, business-only" },
    ],
    variants: [
      { id: "preview-agency", label: "PreviewPortalLink (agency)", render: () => <Stage width={380}><PreviewPortalLink variant="agency" /></Stage> },
      { id: "preview-business", label: "PreviewPortalLink (business)", render: () => <Stage width={380}><PreviewPortalLink variant="business" /></Stage> },
      { id: "agent-demo", label: "AgentDemoLink (business)", render: () => <Stage width={380}><AgentDemoLink /></Stage> },
    ],
    render: () => <Stage width={380}><PreviewPortalLink variant="agency" /></Stage>,
  },
  {
    id: "s2-welcome-call",
    name: "AgencyWelcomeCallEditor (account-only)",
    category: "forms",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "ACCOUNT-ONLY (no business counterpart). The welcome-call script editor: add / reorder / edit / reset the talking points an agency uses on a client's intro call. Mounts the REAL component seeded with the default script.",
    keywords: ["welcome call", "script", "editor", "reorder", "agency", "account-only"],
    sources: [{ path: "components/welcome-call/AgencyWelcomeCallEditor.tsx", note: "real component, DEFAULT_WELCOME_CALL_SCRIPT" }],
    render: () => <div style={{ width: "100%", maxWidth: 520 }}><AgencyWelcomeCallEditor initialPoints={DEFAULT_WELCOME_CALL_SCRIPT} /></div>,
  },
  {
    id: "s2-connect-crm",
    name: "ConnectCrmPanel (account-only)",
    category: "cards",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "ACCOUNT-ONLY. The CRM-interest request wall: search + a grid of CRM tiles with demand counts and a \"Request\" action (optimistic), plus a concierge CTA. It requests interest, it does not connect a live integration. Shown as a representation (needs the CRM catalogue + counts).",
    keywords: ["crm", "connect", "integration", "request", "account-only", "concierge"],
    sources: [{ path: "components/account/crm/ConnectCrmPanel.tsx", note: "real component (representation — catalogue/counts props)" }],
    render: () => (
      <div style={{ width: "100%", maxWidth: 520 }}>
        <AccountCard title="Connect your CRM" subtitle="Tell us which CRM you use and we'll prioritise it" icon={<ArrowsClockwise size={17} weight="regular" />}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(130px,1fr))", gap: 10 }}>
            {["Reapit", "Alto", "Jupix", "Street", "Dezrez", "Expert Agent"].map((c, i) => (
              <div key={c} style={{ border: "1px solid rgba(23,23,30,0.1)", borderRadius: 12, padding: "12px 12px", display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: "#2d1810" }}>{c}</span>
                <span style={{ fontSize: 11, color: "#9a948c" }}>{12 - i * 2} agencies want this</span>
                <Button variant="secondary" size="sm">Request</Button>
              </div>
            ))}
          </div>
        </AccountCard>
        <ReprNote>Representation — the real ConnectCrmPanel takes a CRM catalogue + demand counts + the set already requested, with search and an optimistic Request action.</ReprNote>
      </div>
    ),
  },
];

// ── SET8 — emails + templates + connections ─────────────────────────────────

const connDemoAgent: ConnectionsMatrixDemo = { outlookOn: true, imapOn: false, imapSends: false, imapReadIssue: false, waOn: true };
const connDemoProgression: ConnectionsMatrixDemo = { outlookOn: false, imapOn: true, imapSends: true, imapReadIssue: false, waOn: false };

function TabPanel({ children }: { children: ReactNode }) {
  return <div style={{ padding: 16, fontSize: 13, color: "var(--agent-text-muted,#9a8a7f)" }}>{children}</div>;
}

function LaunchWeeklyBrief() {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ display: "flex", justifyContent: "center" }}>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>Preview weekly brief</Button>
      <WeeklyBriefPreviewModal open={open} onClose={() => setOpen(false)} subject="Your week on 1 Sample Street" html={SAMPLE_EMAIL_HTML} />
    </div>
  );
}

function TemplateRichEditorDemo() {
  const [html, setHtml] = useState("<p>Hi {{firstName}},</p><p>Just a quick update on {{address}}. Searches are back and everything looks clear.</p>");
  return <div style={{ width: "100%", maxWidth: 520 }}><TemplateRichEditor initialHtml={html} onChange={setHtml} placeholder="Write your template..." /></div>;
}

const SET8_ENTRIES: ComponentEntry[] = [
  {
    id: "s2-emails-tabs",
    name: "EmailsTabs (Style / Voice / Sender)",
    category: "tabs",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The emails-settings tab strip (Style / Voice / Sender), where only the active tab mounts and leaving Style triggers a refresh. SHARED across both clusters. Mounts the REAL component with placeholder panels.",
    keywords: ["emails", "tabs", "style", "voice", "sender", "settings"],
    sources: [{ path: "components/account/emails/EmailsTabs.tsx", note: "real component" }],
    render: () => <div style={{ width: "100%", maxWidth: 560 }}><EmailsTabs words={<TabPanel>Voice &amp; tone controls</TabPanel>} style={<TabPanel>Email design studio</TabPanel>} sender={<TabPanel>Sending address setup</TabPanel>} /></div>,
  },
  {
    id: "s2-email-editors",
    name: "Milestone + automated email editors",
    category: "forms",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The agency/business email copy editors: AgencyMilestoneEmailsEditor (a scenario rail + edit-in-place milestone email canvas, layering the agency's copy over the Sales Progressor default, with reset), AutomatedEmailsList (compact rows per email family opening a drawer editor), and the six per-family copy editors (Portal invite / Completion pack / Exchange-day / Client chase / Weekly update / Onward nudge). SHARED (different base endpoints per cluster). Shown as a representation — they fetch + save resolved copy.",
    keywords: ["emails", "editor", "milestone", "automated", "copy", "drawer", "reset"],
    sources: [
      { path: "components/account/emails/AgencyMilestoneEmailsEditor.tsx", note: "scenario rail + canvas" },
      { path: "components/account/emails/AutomatedEmailsList.tsx", note: "rows → drawer editor" },
      { path: "components/account/emails/ClientChaseEditor.tsx", note: "+ 5 sibling copy editors (PortalInvite/CompletionPack/ExchangeDayClient/WeeklyUpdate/OnwardNudge)" },
    ],
    render: () => (
      <div style={{ width: "100%", maxWidth: 560 }}>
        <div style={{ display: "grid", gridTemplateColumns: "150px 1fr", gap: 12, border: "1px solid rgba(23,23,30,0.08)", borderRadius: 14, overflow: "hidden", background: "#fff", minHeight: 220 }}>
          <div style={{ borderRight: "1px solid rgba(23,23,30,0.06)", padding: 10, display: "grid", gap: 4, background: "rgba(23,23,30,0.02)" }}>
            {["Seller", "Buyer"].map((s) => <div key={s} style={{ fontSize: 11, fontWeight: 700, color: "#9a948c", textTransform: "uppercase", padding: "4px 6px" }}>{s}</div>)}
            {["Instruct solicitor", "Searches ordered", "Enquiries raised", "Exchange"].map((t, i) => <div key={t} style={{ fontSize: 12.5, fontWeight: i === 1 ? 650 : 500, color: i === 1 ? CORAL : "#46433f", background: i === 1 ? "rgba(255,107,74,0.1)" : "transparent", borderRadius: 7, padding: "7px 8px" }}>{t}</div>)}
          </div>
          <div style={{ padding: 14, display: "grid", gap: 8, alignContent: "start" }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: "#9a948c", textTransform: "uppercase" }}>Searches ordered · Buyer</span>
            <div style={{ fontSize: 13.5, fontWeight: 650, color: "#2d1810" }}>Your solicitor has ordered the searches.</div>
            <div style={{ fontSize: 12.5, lineHeight: 1.5, color: "#46433f" }}>Edit-in-place canvas, layered over the Sales Progressor default, with a reset-to-default control.</div>
          </div>
        </div>
        <ReprNote>Representation of the milestone editor + automated-emails list. The real editors fetch the resolved copy and save the agency/business version over the default; the list opens each family in an AccountDrawer.</ReprNote>
      </div>
    ),
  },
  {
    id: "s2-email-studio",
    name: "EmailStudio vs EmailBrandingStudio (near-duplicate)",
    category: "forms",
    status: "not-reviewed",
    conformance: "reimplementation",
    summary: "NEAR-DUPLICATE PAIR, flag-gated by emailStudioEnabled. EmailStudio is the richer client-email designer (Looks, gradient drag, type ramp, grid pickers, logo upload, saves an expanded theme); EmailBrandingStudio is the legacy 3-step logo / colours / finishing wizard it replaced. Business uses a theme-only house style (no logo). Shown as a representation — both save a brand theme via an endpoint.",
    keywords: ["email", "studio", "branding", "design", "logo", "theme", "near-duplicate"],
    sources: [
      { path: "components/account/v2/EmailStudio.tsx", note: "richer designer (flag on)" },
      { path: "components/account/v2/EmailBrandingStudio.tsx", note: "legacy wizard (flag off)" },
    ],
    render: () => (
      <div style={{ width: "100%", maxWidth: 520 }}>
        <AccountCard title="Email design" subtitle="How your client emails look" icon={<Envelope size={17} weight="regular" />}>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {["Classic", "Bold header", "Minimal", "Branded tile"].map((l, i) => (
              <div key={l} style={{ width: 110, borderRadius: 10, overflow: "hidden", border: i === 1 ? `2px solid ${CORAL}` : "1px solid rgba(23,23,30,0.1)" }}>
                <div style={{ height: 26, background: i === 1 ? CORAL : "#2d1810" }} />
                <div style={{ padding: 8, display: "grid", gap: 4 }}><span style={{ height: 6, width: "70%", background: "rgba(23,23,30,0.15)", borderRadius: 3 }} /><span style={{ height: 6, width: "90%", background: "rgba(23,23,30,0.1)", borderRadius: 3 }} /></div>
                <div style={{ fontSize: 10.5, fontWeight: 600, color: "#6b6560", padding: "0 8px 8px" }}>{l}</div>
              </div>
            ))}
          </div>
        </AccountCard>
        <ReprNote>Representation — EmailStudio (flag on) adds gradient drag, a type ramp and grid pickers over this; EmailBrandingStudio (flag off) is the legacy 3-step wizard. Both need a BrandingInitial + save endpoint.</ReprNote>
      </div>
    ),
  },
  {
    id: "s2-sender-domain",
    name: "Sending address — SenderDomainSection vs SendingAddressesSection",
    category: "forms",
    status: "not-reviewed",
    conformance: "reimplementation",
    summary: "NEAR-DUPLICATE PAIR (same tab slot, different model). SenderDomainSection is the business-wide default-domain wizard (scope business|client; loading / overview / method / single-input / single-sent / domain-input / domain-records / verified; step pips + method choice-cards); SendingAddressesSection is the per-user verified-addresses manager. Shown as a representation (both verify DNS / send test over the network). Note: SenderDomainSection has a `preview` prop that bypasses the network for /dev/sender-states.",
    keywords: ["sender", "domain", "sending address", "dns", "verify", "wizard", "near-duplicate"],
    sources: [
      { path: "components/progression/SenderDomainSection.tsx", note: "business-wide domain wizard (has preview prop)" },
      { path: "components/verified-emails/SendingAddressesSection.tsx", note: "per-user verified addresses" },
    ],
    render: () => (
      <div style={{ width: "100%", maxWidth: 520 }}>
        <AccountCard title="Sending address" subtitle="Where your client emails come from" icon={<PaperPlaneTilt size={17} weight="regular" />}>
          <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
            {["Use your domain", "Verify an address"].map((m, i) => (
              <div key={m} style={{ flex: 1, border: i === 0 ? `2px solid ${CORAL}` : "1px solid rgba(23,23,30,0.1)", borderRadius: 12, padding: 12, fontSize: 12.5, fontWeight: 600, color: i === 0 ? "#2d1810" : "#6b6560" }}>{m}</div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 6 }}>{[0, 1, 2, 3].map((p) => <span key={p} style={{ height: 5, flex: 1, borderRadius: 3, background: p === 0 ? CORAL : "rgba(23,23,30,0.12)" }} />)}</div>
        </AccountCard>
        <ReprNote>Representation — SenderDomainSection runs a multi-step domain / single-address wizard (DNS records → verify); SendingAddressesSection manages per-user verified addresses. Same tab slot, two models.</ReprNote>
      </div>
    ),
  },
  {
    id: "s2-templates-manager",
    name: "EmailTemplatesManager (template library)",
    category: "forms",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The saved-reply template library: search + list + row actions, a create/edit editor (rich body + live preview against a real file), duplicate / delete (confirm dialog), and a Company / Personal scope switch (SegmentedSwitch, company-scope gated by canManageCompany). SHARED. Shown as a representation (fetches + mutates templates).",
    keywords: ["templates", "email", "library", "crud", "company", "personal", "confirm"],
    sources: [{ path: "components/account/templates/EmailTemplatesManager.tsx", note: "real component (representation)" }],
    render: () => (
      <div style={{ width: "100%", maxWidth: 520 }}>
        <AccountCard title="Saved reply templates" subtitle="Reusable email templates" icon={<Envelope size={17} weight="regular" />} headerAction={<Button variant="primary" size="sm" style={coralBtn}>New template</Button>}>
          <div style={{ display: "grid", gap: 8 }}>
            {["Searches ready", "Chasing the other side", "Exchange confirmed"].map((t) => (
              <div key={t} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "11px 12px", border: "1px solid rgba(23,23,30,0.08)", borderRadius: 10 }}>
                <span style={{ fontSize: 13.5, fontWeight: 600, color: "#2d1810" }}>{t}</span>
                <RowActionsMenu items={[{ label: "Edit", onClick: () => {} }, { label: "Duplicate", onClick: () => {} }, { label: "Remove", onClick: () => {}, danger: true }]} />
              </div>
            ))}
          </div>
        </AccountCard>
        <ReprNote>Representation — the real manager fetches templates, has a rich create/edit editor with live preview against a real file, duplicate/delete behind a confirm dialog, and a Company/Personal SegmentedSwitch.</ReprNote>
      </div>
    ),
  },
  {
    id: "s2-template-rich-editor",
    name: "TemplateRichEditor (rich-text body)",
    category: "text-inputs",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The contentEditable rich-text editor behind the template manager: bold / italic / lists / link plus an insert-variable token menu ({{firstName}}, {{address}}). No network of its own. Mounts the REAL component.",
    keywords: ["template", "rich text", "editor", "contenteditable", "insert variable"],
    sources: [{ path: "components/account/templates/TemplateRichEditor.tsx", note: "real component" }],
    render: () => <TemplateRichEditorDemo />,
  },
  {
    id: "s2-connections-matrix",
    name: "ConnectionsMatrix (capability × channel grid)",
    category: "tables",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The connections capability matrix: five capabilities × three channels (Outlook / email / WhatsApp), each cell na / off / partial / on with an amber \"needs attention\" state. variant=\"progression\" rewords the rows for a progression business. SHARED. Mounts the REAL component via its `demo` prop (no network).",
    keywords: ["connections", "matrix", "capability", "channel", "outlook", "whatsapp", "grid"],
    sources: [{ path: "components/account/ConnectionsMatrix.tsx", note: "real component, demo prop (no fetch)" }],
    variants: [
      { id: "agent", label: "Agent variant", render: () => <div style={{ width: "100%", maxWidth: 560 }}><ConnectionsMatrix demo={connDemoAgent} variant="agent" /></div> },
      { id: "progression", label: "Progression variant", render: () => <div style={{ width: "100%", maxWidth: 560 }}><ConnectionsMatrix demo={connDemoProgression} variant="progression" /></div> },
    ],
    render: () => <div style={{ width: "100%", maxWidth: 560 }}><ConnectionsMatrix demo={connDemoAgent} variant="agent" /></div>,
  },
  {
    id: "s2-connection-cards",
    name: "Connection cards — Outlook / IMAP / WhatsApp",
    category: "cards",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The three connect cards + their launcher row (ConnectionsCardsRow): AccountConnectionsCard (Outlook OAuth connect/sync/disconnect + consent), ImapConnectionCard (provider tiles → app-password guide → fields, send-from option, per-inbox error states), WhatsAppConnectionCard (QR pairing + consent + auto-task toggle). SHARED verbatim. Shown as a representation — each fetches live connection status + runs OAuth / QR flows.",
    keywords: ["connections", "outlook", "imap", "whatsapp", "oauth", "qr", "cards", "consent"],
    sources: [
      { path: "components/account/ConnectionsCardsRow.tsx", note: "3-card launcher row" },
      { path: "components/account/AccountConnectionsCard.tsx", note: "Outlook OAuth" },
      { path: "components/account/ImapConnectionCard.tsx", note: "IMAP provider tiles + app-password" },
      { path: "components/account/WhatsAppConnectionCard.tsx", note: "WhatsApp QR pairing" },
    ],
    render: () => (
      <div style={{ width: "100%", maxWidth: 560 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 10 }}>
          {[{ n: "Outlook", on: true }, { n: "Email (IMAP)", on: false }, { n: "WhatsApp", on: true }].map((c) => (
            <div key={c.n} style={{ border: "1px solid rgba(23,23,30,0.1)", borderRadius: 12, padding: 14, display: "grid", gap: 8, background: "#fff" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: 13, fontWeight: 650, color: "#2d1810" }}>{c.n}</span>
                <Pill tone={c.on ? "success" : "muted"} size="sm" glass={c.on}>{c.on ? "Connected" : "Not set up"}</Pill>
              </div>
              <Button variant={c.on ? "secondary" : "primary"} size="sm" style={c.on ? undefined : coralBtn}>{c.on ? "Manage" : "Connect"}</Button>
            </div>
          ))}
        </div>
        <ReprNote>Representation — the real cards (polished earlier this session) fetch live status and run OAuth / app-password / QR flows; the launcher row opens each full card in a modal.</ReprNote>
      </div>
    ),
  },
  {
    id: "s2-provider-logos",
    name: "Provider logos (inbox brand marks)",
    category: "identity",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The inline-SVG email-provider brand marks used by the IMAP connect flow (Gmail / Outlook / iCloud / Zoho / Yahoo / generic), plus ProviderLogo which resolves the right mark from a provider name or email address. Mounts the REAL marks.",
    keywords: ["provider", "logo", "gmail", "outlook", "icloud", "imap", "brand mark", "svg"],
    sources: [{ path: "components/account/provider-logos.tsx", note: "real inline-SVG marks" }],
    render: () => (
      <Stage width={420}>
        <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap", justifyContent: "center" }}>
          <GmailLogo /><OutlookLogo /><ICloudLogo /><ZohoLogo /><YahooLogo /><GenericMailLogo />
          <ProviderLogo provider="gmail" email="jordan@example-estates.co.uk" />
        </div>
      </Stage>
    ),
  },
  {
    id: "s2-weekly-brief-modal",
    name: "WeeklyBriefPreviewModal",
    category: "modals",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The weekly-brief preview modal: iframes a supplied weekly-brief email HTML (subject + body), with loading / empty states. Presentational (used on notification previews + /dev). Mounts the REAL modal (launch below) with fixture HTML.",
    keywords: ["weekly brief", "modal", "preview", "iframe", "email"],
    sources: [{ path: "components/account/WeeklyBriefPreviewModal.tsx", note: "real component, launched" }],
    render: () => <Stage width={360}><LaunchWeeklyBrief /></Stage>,
  },
];

// ── Phase 3 representation helpers ──────────────────────────────────────────
/** A titled frame for a page-level representation + a flagged repr note. */
function P3Frame({ children, note }: { children: ReactNode; note: string }) {
  return (
    <div style={{ width: "100%" }}>
      <div style={{ border: "1px solid rgba(23,23,30,0.08)", borderRadius: 16, overflow: "hidden", background: "#fff", boxShadow: "0 1px 3px rgba(30,20,15,0.05)" }}>{children}</div>
      <ReprNote>{note}</ReprNote>
    </div>
  );
}
const cardSkel = (h: number): CSSProperties => ({ height: h, borderRadius: 12, background: "rgba(23,23,30,0.05)", border: "1px solid rgba(23,23,30,0.06)" });
function Bar({ w, h = 8, c = "rgba(23,23,30,0.14)" }: { w: number | string; h?: number; c?: string }) {
  return <span style={{ display: "block", height: h, width: typeof w === "number" ? w : w, borderRadius: 4, background: c }} />;
}

// ── P3A — All Files (/agent/transactions) ───────────────────────────────────

const P3A_ENTRIES: ComponentEntry[] = [
  {
    id: "p3-files-views",
    name: "All Files — the 4 views (pipeline / list / forecast / map)",
    category: "data-heavy",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The All Files workspace (`/agent/transactions`, titled \"All Files\"): FilesWorkspace orchestrates a 4-view switcher — PipelineBoard (kanban across 6 conveyancing stages with per-column counts + fee totals), the List view (TransactionListWithSearch → sortable TransactionTable), ForecastView (revenue/volume chart with a confidence band + Fees/Files toggle + MonthlyTargetMenu), and the Map view (MapView → MapLibre PropertyMap). Representations — these are session/DB/visibility-scoped server composites (the Map also geocodes + fetches /api/area-sales).",
    keywords: ["all files", "transactions", "pipeline", "kanban", "list", "forecast", "map", "views"],
    sources: [
      { path: "components/transactions/FilesWorkspace.tsx", note: "4-view orchestrator" },
      { path: "components/transactions/PipelineBoard.tsx", note: "kanban" },
      { path: "components/transactions/TransactionTable.tsx", note: "list/table" },
      { path: "components/transactions/ForecastView.tsx", note: "forecast chart (+ MonthlyTargetMenu)" },
      { path: "components/transactions/map/MapView.tsx", note: "map (MapLibre, geocode, area-sales)" },
    ],
    variants: [
      { id: "pipeline", label: "Pipeline (kanban)", render: () => <P3Frame note="Representation of PipelineBoard — 6 conveyancing-stage columns with per-column file counts + fee totals; busiest stage flagged."><div style={{ display: "grid", gridTemplateColumns: "repeat(6,1fr)", gap: 8, padding: 12 }}>{["Instructed", "Searches", "Enquiries", "Replies", "Exchange", "Completion"].map((s, i) => (<div key={s} style={{ display: "grid", gap: 6 }}><div style={{ fontSize: 10.5, fontWeight: 700, color: "#6b6560", textTransform: "uppercase" }}>{s}</div><div style={{ fontSize: 11, color: "#9a948c" }}>{[4, 3, 5, 2, 1, 2][i]} files</div>{Array.from({ length: [2, 2, 3, 1, 1, 1][i] }).map((_, k) => <div key={k} style={cardSkel(44)} />)}</div>))}</div></P3Frame> },
      { id: "list", label: "List + table", render: () => <P3Frame note="Representation of TransactionListWithSearch → TransactionTable: address search + status tabs (all/active/on-hold/completed/withdrawn), sortable header, optional agency/assigned columns."><div style={{ padding: 12, display: "grid", gap: 10 }}><div style={{ display: "flex", gap: 8 }}><div style={{ ...cardSkel(34), flex: 1 }} />{["All", "Active", "On hold"].map((t, i) => <span key={t} style={{ fontSize: 12, fontWeight: 600, padding: "7px 12px", borderRadius: 8, background: i === 1 ? "rgba(255,107,74,0.1)" : "transparent", color: i === 1 ? CORAL : "#6b6560" }}>{t}</span>)}</div><div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1fr", gap: 10, fontSize: 10.5, fontWeight: 700, color: "#9a948c", textTransform: "uppercase", padding: "0 4px" }}><span>Property</span><span>Stage</span><span>Risk</span><span>Exchange</span></div>{Array.from({ length: 5 }).map((_, i) => <div key={i} style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1fr", gap: 10, alignItems: "center", padding: "10px 4px", borderTop: "0.5px solid rgba(23,23,30,0.08)" }}><Bar w={"70%"} /><Bar w={"55%"} /><Bar w={40} c="rgba(201,125,26,0.4)" /><Bar w={"50%"} /></div>)}</div></P3Frame> },
      { id: "forecast", label: "Forecast chart", render: () => <P3Frame note="Representation of ForecastView: revenue/volume with a confidence band, a Fees/Files toggle, hover tips, and the director-editable MonthlyTargetMenu; click a month to filter."><div style={{ padding: 16 }}><div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}><Bar w={120} h={14} /><div style={{ display: "inline-flex", gap: 4, background: "rgba(23,23,30,0.05)", borderRadius: 8, padding: 3 }}>{["Fees", "Files"].map((t, i) => <span key={t} style={{ fontSize: 11, fontWeight: 600, padding: "4px 10px", borderRadius: 6, background: i === 0 ? "#fff" : "transparent", color: i === 0 ? "#2d1810" : "#9a948c" }}>{t}</span>)}</div></div><svg viewBox="0 0 300 90" width="100%" height="110" preserveAspectRatio="none"><path d="M0 70 L50 60 L100 64 L150 45 L200 50 L250 30 L300 34" fill="none" stroke={CORAL} strokeWidth="2" /><path d="M0 78 L50 70 L100 74 L150 58 L200 64 L250 46 L300 50 L300 90 L0 90 Z" fill="rgba(255,107,74,0.08)" /></svg></div></P3Frame> },
      { id: "map", label: "Map view", render: () => <P3Frame note="Representation of MapView → PropertyMap (MapLibre, client-only ssr:false): plots the book by postcode (geocoded via postcodes.io) with market-share from /api/area-sales + Street View. Not mounted (live tiles/network)."><div style={{ height: 220, background: "linear-gradient(135deg,#eef3f0,#e7eef3)", position: "relative", display: "flex", alignItems: "center", justifyContent: "center" }}><span style={{ fontSize: 12, color: "#9a948c" }}>MapLibre canvas (fixture)</span></div></P3Frame> },
    ],
    render: () => <P3Frame note="Representation of the All Files 4-view workspace (pipeline shown)."><div style={{ display: "grid", gridTemplateColumns: "repeat(6,1fr)", gap: 8, padding: 12 }}>{["Instructed", "Searches", "Enquiries", "Replies", "Exchange", "Completion"].map((s) => (<div key={s} style={{ display: "grid", gap: 6 }}><div style={{ fontSize: 10.5, fontWeight: 700, color: "#6b6560", textTransform: "uppercase" }}>{s}</div><div style={cardSkel(44)} /></div>))}</div></P3Frame>,
  },
  {
    id: "p3-files-filtering",
    name: "All Files — stat strip, filter menu, active-filter banner",
    category: "filtering",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The All Files filtering layer: FilesStatStrip (clickable stat/segment tiles that toggle filters), FilterMenu (a sectioned multi-select popover — Your team / Needs attention / Service / Progressor / Agency — with per-lens counts), and ActiveFilterBanner (the hub/month active-filter banner with a count + clear link, shown when you arrive filtered). The banner mounts the REAL component.",
    keywords: ["all files", "filter", "stat strip", "segment", "banner", "multi-select"],
    sources: [
      { path: "components/transactions/FilesStatStrip.tsx", note: "clickable stat tiles" },
      { path: "components/transactions/FilterMenu.tsx", note: "sectioned multi-select popover" },
      { path: "components/transactions/ActiveFilterBanner.tsx", note: "real component (mounted)" },
    ],
    variants: [
      { id: "stat-strip", label: "FilesStatStrip (repr)", render: () => <P3Frame note="Representation of FilesStatStrip — clickable tiles that toggle filters."><div style={{ display: "flex", gap: 10, padding: 12 }}>{[["Active", "17"], ["Needs you", "4"], ["Exchanging", "3"], ["On hold", "1"]].map(([k, v], i) => <div key={k} style={{ flex: 1, border: i === 1 ? `2px solid ${CORAL}` : "1px solid rgba(23,23,30,0.1)", borderRadius: 12, padding: "10px 12px" }}><div style={{ fontSize: 18, fontWeight: 700, color: "#2d1810" }}>{v}</div><div style={{ fontSize: 11, color: "#9a948c" }}>{k}</div></div>)}</div></P3Frame> },
      { id: "filter-menu", label: "FilterMenu (repr)", render: () => <P3Frame note="Representation of FilterMenu — sectioned multi-select with per-lens counts."><div style={{ padding: 12, width: 280 }}>{[["Needs attention", ["At risk 4", "Gone quiet 2"]], ["Service", ["Self-progressed 11", "Outsourced 6"]]].map(([sec, items]) => <div key={sec as string} style={{ marginBottom: 10 }}><div style={{ fontSize: 10.5, fontWeight: 700, color: "#9a948c", textTransform: "uppercase", marginBottom: 6 }}>{sec as string}</div>{(items as string[]).map((it) => <label key={it} style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 0", fontSize: 12.5, color: "#46433f" }}><span style={{ width: 15, height: 15, borderRadius: 4, border: "1.5px solid rgba(23,23,30,0.25)" }} />{it}</label>)}</div>)}</div></P3Frame> },
      { id: "active-banner", label: "ActiveFilterBanner (real)", render: () => <Stage wide width={520}><ActiveFilterBanner label="Files exchanging in November" count={3} clearHref="#" /></Stage> },
    ],
    render: () => <Stage wide width={520}><ActiveFilterBanner label="Files exchanging in November" count={3} clearHref="#" /></Stage>,
  },
  {
    id: "p3-files-row",
    name: "All Files — file row + signals (journey / risk / exchange)",
    category: "rows",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The file row (TransactionRowView, 1022 lines) and its inline signals: JourneyBar (the stage/progress bar), RiskBadgeWithPopover (low/medium/high/exchanged health with an explanatory popover), and ExchangeTargetCell (the editable expected-exchange date cell). Representation of a row carrying all three signals (the real row is built from a scoped transaction record + edits via /api/transactions/[id]).",
    keywords: ["all files", "row", "journey bar", "risk", "health", "exchange date", "signals"],
    sources: [
      { path: "components/transactions/TransactionRowView.tsx", note: "the 1022-line row + riskLevelForRow helper" },
      { path: "components/transactions/JourneyBar.tsx", note: "stage/progress bar" },
      { path: "components/transactions/RiskBadgeWithPopover.tsx", note: "risk badge + popover" },
      { path: "components/transactions/ExchangeTargetCell.tsx", note: "editable exchange-target cell (PATCHes)" },
    ],
    render: () => (
      <P3Frame note="Representation of a TransactionRowView with its JourneyBar, RiskBadgeWithPopover and ExchangeTargetCell. The real row is built from a visibility-scoped record; the exchange cell PATCHes /api/transactions/[id] on edit.">
        <div style={{ display: "grid", gridTemplateColumns: "2.4fr 1.4fr auto auto", gap: 14, alignItems: "center", padding: 14 }}>
          <div style={{ display: "flex", gap: 11, alignItems: "center" }}><PropertyThumb photoUrl={null} size={42} /><div><div style={{ fontSize: 13.5, fontWeight: 650, color: "#2d1810" }}>1 Sample Street</div><div style={{ fontSize: 12, color: "#9a948c" }}>Exampleton EX1 2AB · Example Estates</div></div></div>
          <div><div style={{ display: "flex", gap: 3, marginBottom: 4 }}>{Array.from({ length: 6 }).map((_, i) => <span key={i} style={{ flex: 1, height: 5, borderRadius: 3, background: i < 3 ? CORAL : "rgba(23,23,30,0.1)" }} />)}</div><span style={{ fontSize: 11, color: "#9a948c" }}>Enquiries</span></div>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, fontWeight: 600, color: "var(--agent-warning,#C97D1A)" }}><WarningCircle size={14} weight="fill" /> Medium</span>
          <span style={{ fontSize: 12.5, fontWeight: 600, color: "#2d1810" }}>Exch. ~12 Dec</span>
        </div>
      </P3Frame>
    ),
  },
  {
    id: "p3-files-empty",
    name: "AllFilesEmptyState (onboarding hero)",
    category: "empty-error",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The full-bleed All Files onboarding hero shown before any files exist, audience-scoped (agency vs progressor; a hasClients variant for progressors). Mounts the REAL component.",
    keywords: ["all files", "empty state", "onboarding", "hero", "agency", "progressor"],
    sources: [{ path: "components/transactions/AllFilesEmptyState.tsx", note: "real component" }],
    variants: [
      { id: "agency", label: "Agency", render: () => <div style={{ width: "100%" }}><AllFilesEmptyState audience="agency" /></div> },
      { id: "progressor", label: "Progressor", render: () => <div style={{ width: "100%" }}><AllFilesEmptyState audience="progressor" hasClients /></div> },
    ],
    render: () => <div style={{ width: "100%" }}><AllFilesEmptyState audience="agency" /></div>,
  },
  {
    id: "p3-floating-file-preview",
    name: "FloatingFilePreview (row quick-look)",
    category: "cards",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The right-side floating glass preview opened from a file row: latest note, next reminder and handling-team contacts (via the getFilePreviewExtras server action), embedding the ComposeEmailModal + AddNoteModal. Representation (server-action + modal-coupled).",
    keywords: ["file preview", "floating", "quick look", "glass", "note", "reminder"],
    sources: [{ path: "components/transactions/FloatingFilePreview.tsx", note: "getFilePreviewExtras action + embedded modals (representation)" }],
    render: () => (
      <P3Frame note="Representation of FloatingFilePreview — the real panel fetches latest note / next reminder / handling-team via getFilePreviewExtras and embeds ComposeEmailModal + AddNoteModal.">
        <div style={{ padding: 16, display: "grid", gap: 12, maxWidth: 320 }}>
          <div style={{ display: "flex", gap: 11, alignItems: "center" }}><PropertyThumb photoUrl={null} size={44} /><div><div style={{ fontSize: 13.5, fontWeight: 650, color: "#2d1810" }}>1 Sample Street</div><div style={{ fontSize: 12, color: "#9a948c" }}>Exampleton EX1 2AB</div></div></div>
          <div style={{ display: "grid", gap: 6 }}><span style={LBL}>Latest note</span><Bar w={"90%"} /><Bar w={"70%"} /></div>
          <div style={{ display: "grid", gap: 6 }}><span style={LBL}>Next reminder</span><Bar w={"60%"} /></div>
          <div style={{ display: "flex", gap: 8 }}><Button variant="primary" size="sm" style={coralBtn}>Email</Button><Button variant="secondary" size="sm">Add note</Button></div>
        </div>
      </P3Frame>
    ),
  },
];

// ── P3B — New sale creation (/agent/transactions/new) ───────────────────────

const P3B_ENTRIES: ComponentEntry[] = [
  {
    id: "p3-new-sale-flow",
    name: "NewSaleFlow (create-a-sale orchestrator)",
    category: "forms",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The master create-a-sale flow (`/agent/transactions/new`): a staged client orchestrator that wires the memo drop-zone, research, the two-stage form, the earnings builder and all the guard/submit modals, saving via createTransactionAction / saveDraftAction / discardDraftAction (+ Stripe key, Sentry). Representation — server-action + property-intel + Stripe coupled; constituents catalogued separately below.",
    keywords: ["new sale", "create", "flow", "orchestrator", "draft", "wizard"],
    sources: [{ path: "components/transactions-v2/NewSaleFlow.tsx", note: "master orchestrator (representation)" }],
    render: () => (
      <P3Frame note="Representation of NewSaleFlow — the real flow drives HeroCard → Research → Stage 1/2 form → Earnings → submit, with createTransaction/saveDraft/discardDraft actions, usePropertyIntel and a Stripe key.">
        <div style={{ padding: 16, display: "grid", gap: 12 }}>
          <div style={cardSkel(72)} />
          <div style={{ display: "flex", gap: 6 }}>{["Property", "Details", "Earnings", "Review"].map((s, i) => <span key={s} style={{ fontSize: 11.5, fontWeight: 600, padding: "5px 11px", borderRadius: 999, background: i === 0 ? CORAL : "rgba(23,23,30,0.06)", color: i === 0 ? "#fff" : "#9a948c" }}>{s}</span>)}</div>
          <div style={cardSkel(120)} />
        </div>
      </P3Frame>
    ),
  },
  {
    id: "p3-new-sale-hero",
    name: "New sale — memo hero + research + dossier",
    category: "cards",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The top of the new-sale flow: HeroCard (a memo-of-sale drop zone that extracts fields via /api/agent/memo-parse) with its MemoStatusBar (parse/progress states), plus the property ResearchPanel and PropertyDossier (worth / sold-prices), both fed by the property-intel lookup. Representations (upload + network).",
    keywords: ["new sale", "memo", "drop zone", "parse", "research", "dossier", "property intel"],
    sources: [
      { path: "components/transactions-v2/HeroCard.tsx", note: "memo drop → /api/agent/memo-parse" },
      { path: "components/transactions-v2/hero/MemoStatusBar.tsx", note: "parse/progress states" },
      { path: "components/transactions-v2/ResearchPanel.tsx", note: "property research" },
      { path: "components/transactions-v2/PropertyDossier.tsx", note: "worth / sold prices" },
    ],
    variants: [
      { id: "memo-hero", label: "HeroCard (memo drop)", render: () => <P3Frame note="Representation of HeroCard + MemoStatusBar — drop a memo of sale; it parses to pre-fill the form via /api/agent/memo-parse."><div style={{ padding: 24, display: "grid", gap: 10, placeItems: "center", border: "2px dashed rgba(23,23,30,0.18)", margin: 14, borderRadius: 14 }}><Envelope size={28} weight="regular" color="#9a948c" /><span style={{ fontSize: 13.5, fontWeight: 600, color: "#2d1810" }}>Drop your memo of sale</span><span style={{ fontSize: 12, color: "#9a948c" }}>We&apos;ll read the address, price, parties and solicitors</span></div></P3Frame> },
      { id: "research", label: "ResearchPanel + Dossier", render: () => <P3Frame note="Representation of ResearchPanel + PropertyDossier — property-intel-backed worth estimate + sold-price history."><div style={{ padding: 16, display: "grid", gap: 10 }}><span style={LBL}>Property research</span><div style={{ display: "flex", gap: 10 }}><div style={{ ...cardSkel(60), flex: 1 }} /><div style={{ ...cardSkel(60), flex: 1 }} /></div><Bar w={"80%"} /><Bar w={"60%"} /></div></P3Frame> },
    ],
    render: () => <P3Frame note="Representation of the new-sale memo hero."><div style={{ padding: 24, display: "grid", gap: 10, placeItems: "center", border: "2px dashed rgba(23,23,30,0.18)", margin: 14, borderRadius: 14 }}><Envelope size={28} weight="regular" color="#9a948c" /><span style={{ fontSize: 13.5, fontWeight: 600, color: "#2d1810" }}>Drop your memo of sale</span></div></P3Frame>,
  },
  {
    id: "p3-new-sale-form",
    name: "New sale — the two-stage form",
    category: "forms",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The new-sale form body: Stage1Fields (address / tenure / purchase-type / price), Stage2Sections (an accordion of detail sections), FormChainSection (an in-form chain builder feeding ChainBuildMap), and the presentational form leaves (AddressFields, ContactsSection/ContactCarousel/ContactsRow, SolicitorSection, NotesSection, CollapsibleSection/SectionAccordion, FieldIndicator, RequiredPrompt, OutsourcedBanner, PortalInvitePrompt). Representation.",
    keywords: ["new sale", "form", "stage 1", "stage 2", "address", "contacts", "solicitor", "chain builder"],
    sources: [
      { path: "components/transactions-v2/form/Stage1Fields.tsx", note: "core fields" },
      { path: "components/transactions-v2/form/Stage2Sections.tsx", note: "accordion sections" },
      { path: "components/transactions-v2/form/FormChainSection.tsx", note: "in-form chain builder" },
      { path: "components/chain/ChainBuildMap.tsx", note: "visual chain-build map" },
      { path: "components/transactions-v2/form/ContactCarousel.tsx", note: "+ AddressFields/ContactsSection/SolicitorSection/NotesSection/CollapsibleSection/FieldIndicator/RequiredPrompt/OutsourcedBanner/PortalInvitePrompt leaves" },
    ],
    render: () => (
      <P3Frame note="Representation of Stage1Fields + Stage2Sections + the form leaves (contacts carousel, solicitor, notes, collapsibles) + FormChainSection → ChainBuildMap.">
        <div style={{ padding: 16, display: "grid", gap: 12 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>{["Address", "Tenure", "Purchase type", "Price"].map((l) => <div key={l} style={{ display: "grid", gap: 5 }}><span style={LBL}>{l}</span><div style={cardSkel(38)} /></div>)}</div>
          {["Contacts", "Solicitor", "Chain", "Notes"].map((s, i) => <div key={s} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "11px 12px", border: "1px solid rgba(23,23,30,0.08)", borderRadius: 10 }}><span style={{ fontSize: 13, fontWeight: 600, color: "#2d1810" }}>{s}</span><CaretDown size={14} style={{ transform: i === 0 ? "rotate(180deg)" : undefined }} /></div>)}
        </div>
      </P3Frame>
    ),
  },
  {
    id: "p3-new-sale-earnings",
    name: "New sale — earnings, editable hero, progressor picker",
    category: "cards",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "EarningsBuilder (an agent-fee / referral / broker / fee-tier / trial calculator), SaleHeroEditable (the editable address / price / type summary) and ProgressorPicker (self-progress vs send-to-a-progression-business). EarningsBuilder + SaleHeroEditable + ProgressorPicker are pure-ish; representation here.",
    keywords: ["new sale", "earnings", "fee", "calculator", "progressor picker", "self-progress"],
    sources: [
      { path: "components/transactions-v2/EarningsBuilder.tsx", note: "fee/earnings calculator" },
      { path: "components/transactions-v2/SaleHeroEditable.tsx", note: "editable sale hero" },
      { path: "components/transactions-v2/ProgressorPicker.tsx", note: "self vs send-to-us" },
    ],
    render: () => (
      <P3Frame note="Representation of EarningsBuilder + SaleHeroEditable + ProgressorPicker.">
        <div style={{ padding: 16, display: "grid", gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}><span style={{ color: "#46433f" }}>Agent fee (1.25%)</span><b style={{ color: "#2d1810" }}>£6,063</b></div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}><span style={{ color: "#46433f" }}>Referral to broker</span><b style={{ color: "#2d1810" }}>£250</b></div>
          <div style={{ display: "flex", gap: 10, marginTop: 4 }}>{["Self-progress", "Send to a progressor"].map((t, i) => <div key={t} style={{ flex: 1, border: i === 0 ? `2px solid ${CORAL}` : "1px solid rgba(23,23,30,0.1)", borderRadius: 12, padding: 12, fontSize: 12.5, fontWeight: 600, color: i === 0 ? "#2d1810" : "#6b6560" }}>{t}</div>)}</div>
        </div>
      </P3Frame>
    ),
  },
  {
    id: "p3-new-sale-modals",
    name: "New sale — guard & submit modals/overlays",
    category: "modals",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The new-sale modals + overlays: SubmissionOverlay (full-screen submit progress + slow-threshold), NavAwayModal (unsaved-changes leave guard), DuplicateAddressModal, RelistCatchModal, ChangeFileModal (swap attached memo), and AddCardGateModal (the Stripe add-card billing gate). Representations (several are flow/Stripe-coupled).",
    keywords: ["new sale", "modal", "overlay", "nav away", "duplicate", "relist", "add card", "submit"],
    sources: [
      { path: "components/transactions-v2/SubmissionOverlay.tsx", note: "submit progress overlay" },
      { path: "components/transactions-v2/NavAwayModal.tsx", note: "unsaved-changes guard" },
      { path: "components/transactions-v2/DuplicateAddressModal.tsx", note: "duplicate address" },
      { path: "components/transactions-v2/RelistCatchModal.tsx", note: "relist catch" },
      { path: "components/transactions-v2/form/ChangeFileModal.tsx", note: "swap memo file" },
      { path: "components/progression/AddCardGateModal.tsx", note: "Stripe add-card gate" },
    ],
    render: () => (
      <P3Frame note="Representation of the new-sale guard/submit modals: SubmissionOverlay, NavAwayModal, DuplicateAddressModal, RelistCatchModal, ChangeFileModal, AddCardGateModal (Stripe).">
        <div style={{ padding: 18, display: "grid", gap: 10, placeItems: "center" }}>
          <WarningCircle size={26} weight="regular" color="var(--agent-warning,#C97D1A)" />
          <span style={{ fontSize: 14, fontWeight: 650, color: "#2d1810" }}>You have unsaved changes</span>
          <span style={{ fontSize: 12.5, color: "#9a948c", textAlign: "center" }}>Save this as a draft before you leave?</span>
          <div style={{ display: "flex", gap: 8 }}><Button variant="primary" size="sm" style={coralBtn}>Save draft</Button><Button variant="secondary" size="sm">Discard</Button></div>
        </div>
      </P3Frame>
    ),
  },
  {
    id: "p3-new-sale-drafts",
    name: "New sale — drafts panel + demo hero",
    category: "cards",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "DraftPanel (the saved-drafts list / resume panel) and DemoHeroCard (the \"see how it works\" card that builds a 3-file demo chain via a server action). Representations.",
    keywords: ["new sale", "drafts", "resume", "demo", "see how it works"],
    sources: [
      { path: "components/transactions-v2/DraftPanel.tsx", note: "saved drafts resume" },
      { path: "components/transactions-v2/DemoHeroCard.tsx", note: "add-a-demo action" },
    ],
    render: () => (
      <P3Frame note="Representation of DraftPanel + DemoHeroCard.">
        <div style={{ padding: 16, display: "grid", gap: 10 }}>
          <span style={LBL}>Continue a draft</span>
          {["12 Oak Avenue (2 days ago)", "Flat 4, Mill Court (1 week ago)"].map((d) => <div key={d} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", border: "1px solid rgba(23,23,30,0.08)", borderRadius: 10 }}><span style={{ fontSize: 12.5, color: "#2d1810" }}>{d}</span><span style={{ fontSize: 12, fontWeight: 600, color: CORAL }}>Resume</span></div>)}
        </div>
      </P3Frame>
    ),
  },
];

// ── P3C — Migrate + Chains + Completions ────────────────────────────────────

const P3C_ENTRIES: ComponentEntry[] = [
  {
    id: "p3-migrate-sale",
    name: "MigrateSaleFlow (bring in an existing sale)",
    category: "forms",
    status: "not-reviewed",
    conformance: "reimplementation",
    summary: "The sale-migration flow (`/agent/transactions/migrate`, gated by canMigrateSale): a separate orchestrator that reuses the new-sale leaves (memo parse, Stage 1/2, chain section) and adds MilestoneHistoryGrid — a historical milestone tick grid — then submits migrateBoardwalkSaleAction (a silent import). Representation; the grid is a pure TickMap.",
    keywords: ["migrate", "import", "existing sale", "milestone history", "boardwalk", "tick grid"],
    sources: [
      { path: "components/transactions-v2/MigrateSaleFlow.tsx", note: "migrate orchestrator" },
      { path: "components/transactions-v2/migrate/MilestoneHistoryGrid.tsx", note: "historical milestone tick grid" },
    ],
    render: () => (
      <P3Frame note="Representation of MigrateSaleFlow + MilestoneHistoryGrid — reuses the new-sale leaves and adds a historical milestone tick grid; submits migrateBoardwalkSaleAction (silent import).">
        <div style={{ padding: 16, display: "grid", gap: 10 }}>
          <span style={LBL}>Mark what&apos;s already happened</span>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(8,1fr)", gap: 6 }}>{Array.from({ length: 16 }).map((_, i) => <span key={i} style={{ aspectRatio: "1", borderRadius: 7, background: i < 9 ? "rgba(47,158,99,0.16)" : "rgba(23,23,30,0.05)", border: i < 9 ? "1px solid rgba(47,158,99,0.4)" : "1px solid rgba(23,23,30,0.08)", display: "grid", placeItems: "center" }}>{i < 9 ? <CheckCircleI size={13} weight="fill" color="#2F9E63" /> : null}</span>)}</div>
        </div>
      </P3Frame>
    ),
  },
  {
    id: "p3-chains-workspace",
    name: "ChainsWorkspace (chains command centre)",
    category: "data-heavy",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The standalone chains page (`/agent/chains`): ChainsWorkspace — summary StatCards + 5 animated tabs (chains / needs-chain / confirmed-no-chain / check-ins / push-exchange), search + filter popover, with ChainCard (compact property-led chain card), NoChainSetupCard, CheckInsList, ExchangePushList and ChainsEmptyState. Per-row detail is the ChainDrawer (shared with the file-detail chain tab, already catalogued). Representations.",
    keywords: ["chains", "workspace", "command centre", "check-ins", "push exchange", "no chain", "tabs"],
    sources: [
      { path: "components/chain/ChainsWorkspace.tsx", note: "command centre: statcards + 5 tabs" },
      { path: "components/chain/ChainCard.tsx", note: "compact chain card" },
      { path: "components/chain/NoChainSetupCard.tsx", note: "setup card" },
      { path: "components/chain/CheckInsList.tsx", note: "check-ins tab" },
      { path: "components/chain/ExchangePushList.tsx", note: "push-to-exchange tab" },
      { path: "components/agent/ChainsEmptyState.tsx", note: "empty state" },
    ],
    variants: [
      { id: "workspace", label: "Workspace (tabs + cards)", render: () => <P3Frame note="Representation of ChainsWorkspace — summary StatCards + 5 tabs; per-row opens ChainDrawer."><div style={{ padding: 14, display: "grid", gap: 12 }}><div style={{ display: "flex", gap: 10 }}>{[["Chains", "8"], ["Need a chain", "3"], ["Check-ins due", "5"]].map(([k, v]) => <div key={k} style={{ flex: 1, border: "1px solid rgba(23,23,30,0.1)", borderRadius: 12, padding: "10px 12px" }}><div style={{ fontSize: 17, fontWeight: 700, color: "#2d1810" }}>{v}</div><div style={{ fontSize: 11, color: "#9a948c" }}>{k}</div></div>)}</div><div style={{ display: "flex", gap: 6 }}>{["Chains", "Needs chain", "Confirmed", "Check-ins", "Push"].map((t, i) => <span key={t} style={{ fontSize: 11.5, fontWeight: 600, padding: "5px 10px", borderRadius: 999, background: i === 0 ? CORAL : "rgba(23,23,30,0.06)", color: i === 0 ? "#fff" : "#9a948c" }}>{t}</span>)}</div>{Array.from({ length: 2 }).map((_, i) => <div key={i} style={cardSkel(56)} />)}</div></P3Frame> },
      { id: "check-ins", label: "CheckInsList", render: () => <P3Frame note="Representation of CheckInsList — optimistic check-in rows with the current-user avatar; opens ChainDrawer."><div style={{ padding: 14, display: "grid", gap: 8 }}>{["1 Sample Street", "22 Fictional Road"].map((a) => <div key={a} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 12px", border: "1px solid rgba(23,23,30,0.08)", borderRadius: 10 }}><span style={{ fontSize: 12.5, color: "#2d1810" }}>{a}</span><span style={{ fontSize: 11.5, color: "#9a948c" }}>Last checked 3d ago</span></div>)}</div></P3Frame> },
    ],
    render: () => <P3Frame note="Representation of the chains command centre."><div style={{ padding: 14, display: "flex", gap: 10 }}>{[["Chains", "8"], ["Need a chain", "3"], ["Check-ins due", "5"]].map(([k, v]) => <div key={k} style={{ flex: 1, border: "1px solid rgba(23,23,30,0.1)", borderRadius: 12, padding: "10px 12px" }}><div style={{ fontSize: 17, fontWeight: 700, color: "#2d1810" }}>{v}</div><div style={{ fontSize: 11, color: "#9a948c" }}>{k}</div></div>)}</div></P3Frame>,
  },
  {
    id: "p3-completions",
    name: "Completions (workspace + grouped list)",
    category: "data-heavy",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The completions page (`/agent/completions`) — two parallel UIs on one route: the founder-gated master-detail CompletionsWorkspace (search + Active/Completed tabs, filters, sortable header, neutral-shade selection, a floating CompletionDetailPanel, inline DateMenu/FeeMenu via CompletionCardMenus) and the legacy grouped layout (CompletionsGroupList + CompletionsMomentum finish-line stats + CompletionsTimeline week-ahead + CompletingTodayCard + CompletedSection + CompletionStats). Representations.",
    keywords: ["completions", "master-detail", "workspace", "timeline", "momentum", "completing today"],
    sources: [
      { path: "components/completions/CompletionsWorkspace.tsx", note: "founder-gated master-detail" },
      { path: "components/completions/CompletionDetailPanel.tsx", note: "floating detail panel" },
      { path: "components/completions/CompletionCardMenus.tsx", note: "DateMenu + FeeMenu" },
      { path: "components/completions/CompletionsGroupList.tsx", note: "legacy grouped list" },
      { path: "components/completions/CompletionsMomentum.tsx", note: "finish-line stats" },
      { path: "components/completions/CompletionsTimeline.tsx", note: "week-ahead timeline" },
      { path: "components/completions/CompletingTodayCard.tsx", note: "completing-today readiness" },
    ],
    variants: [
      { id: "workspace", label: "CompletionsWorkspace (master-detail)", render: () => <P3Frame note="Representation of the founder-gated CompletionsWorkspace — master list + floating CompletionDetailPanel, inline DateMenu/FeeMenu."><div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr", gap: 0, minHeight: 240 }}><div style={{ borderRight: "1px solid rgba(23,23,30,0.08)", padding: 12, display: "grid", gap: 8 }}><div style={{ ...cardSkel(30) }} />{Array.from({ length: 4 }).map((_, i) => <div key={i} style={{ padding: "10px 11px", borderRadius: 10, background: i === 1 ? "rgba(23,23,30,0.05)" : "transparent", border: i === 1 ? "1px solid rgba(23,23,30,0.12)" : "1px solid transparent" }}><Bar w={"70%"} /><div style={{ height: 5 }} /><Bar w={"45%"} c="rgba(23,23,30,0.08)" /></div>)}</div><div style={{ padding: 14, display: "grid", gap: 8, alignContent: "start" }}><Bar w={"55%"} h={14} /><div style={cardSkel(50)} /><div style={cardSkel(50)} /></div></div></P3Frame> },
      { id: "grouped", label: "Grouped list + momentum + timeline", render: () => <P3Frame note="Representation of the legacy grouped layout — CompletionsMomentum band, CompletionsTimeline week-ahead, CompletingTodayCard, CompletionsGroupList."><div style={{ padding: 14, display: "grid", gap: 12 }}><div style={{ display: "flex", gap: 10 }}>{[["Completed 30d", "12"], ["Avg turnaround", "11w"], ["On time", "83%"]].map(([k, v]) => <div key={k} style={{ flex: 1, textAlign: "center" }}><div style={{ fontSize: 18, fontWeight: 700, color: "#2d1810" }}>{v}</div><div style={{ fontSize: 10.5, color: "#9a948c" }}>{k}</div></div>)}</div><div style={{ display: "flex", gap: 4 }}>{Array.from({ length: 7 }).map((_, i) => <div key={i} style={{ flex: 1, height: 44, borderRadius: 8, background: i === 2 ? "rgba(255,107,74,0.12)" : "rgba(23,23,30,0.04)", border: i === 2 ? `1px solid ${CORAL}` : "1px solid rgba(23,23,30,0.06)" }} />)}</div></div></P3Frame> },
    ],
    render: () => <P3Frame note="Representation of Completions (grouped layout)."><div style={{ padding: 14, display: "flex", gap: 10 }}>{[["Completed 30d", "12"], ["Avg turnaround", "11w"], ["On time", "83%"]].map(([k, v]) => <div key={k} style={{ flex: 1, textAlign: "center" }}><div style={{ fontSize: 18, fontWeight: 700, color: "#2d1810" }}>{v}</div><div style={{ fontSize: 10.5, color: "#9a948c" }}>{k}</div></div>)}</div></P3Frame>,
  },
];

// ── P3D — hub residuals, work-surface shells, focus, parked ─────────────────
// Note: the hub section cards, reminders feed, enquiries triage, comms feed and
// automated-emails flows already have PRE-AUDIT entries (HUB/REMINDERS/ENQUIRIES
// /COMMS/AUTOEMAILS). P3D/P3E catalogue the DISTINCT page-level compositions +
// residual/alternate surfaces not already covered.

const P3D_ENTRIES: ComponentEntry[] = [
  {
    id: "p3-hub-page",
    name: "Hub page (role-variant shell + banners)",
    category: "shells",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The live hub page (`/agent/hub`): HubView streams role-specific sections (admin / TSP-progressor / external-progressor / business-owner / agency) each with its own greeting + subtitle + empty state (HubEmptyState / ProgressionOwnerEmptyState / progressor ghost) + FirstSaleHero, mounted under CardNudgeBanner + ConnectionRequestBanner. Representation of the page composition — the individual section cards (DiaryCard, AttentionCard, PipelineAtAGlance, WinsCard, HubListCard, ServiceSplitDonut…) already have pre-audit HUB entries.",
    keywords: ["hub", "dashboard", "role variant", "sections", "banner", "first sale"],
    sources: [
      { path: "app/agent/hub/hub-view.tsx", note: "role-variant section streamer" },
      { path: "app/agent/hub/page.tsx", note: "page shell + CardNudgeBanner + ConnectionRequestBanner" },
    ],
    render: () => (
      <P3Frame note="Representation of the hub page composition (role-variant greeting + streamed section grid). The section cards themselves have pre-audit HUB entries.">
        <div style={{ padding: 16, display: "grid", gap: 12 }}>
          <div><Bar w={180} h={18} /><div style={{ height: 6 }} /><Bar w={240} c="rgba(23,23,30,0.08)" /></div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>{Array.from({ length: 4 }).map((_, i) => <div key={i} style={cardSkel(72)} />)}</div>
        </div>
      </P3Frame>
    ),
  },
  {
    id: "p3-hub-preview-residual",
    name: "HubPreview (residual alternate hub)",
    category: "shells",
    status: "not-reviewed",
    conformance: "reimplementation",
    summary: "RESIDUAL. A second, older \"kinetic\" hub implementation at `/agent/hub-preview`, not in nav — uses getHubMomentum / getHubRecentActivity / MomentumRing / RefreshButton. Distinct from the live hub; catalogued as an alternate-implementation residue for comparison (no lifecycle decision).",
    keywords: ["hub", "preview", "residual", "kinetic", "momentum ring", "alternate"],
    sources: [{ path: "app/agent/hub-preview/page.tsx", note: "residual alternate hub (not in nav)" }],
    render: () => (
      <P3Frame note="Representation of the residual HubPreview — the abandoned 'kinetic' hub (MomentumRing + RefreshButton), not in nav. Catalogued for comparison only.">
        <div style={{ padding: 20, display: "grid", gap: 14, placeItems: "center" }}>
          <div style={{ width: 110, height: 110, borderRadius: "50%", border: `8px solid rgba(255,107,74,0.18)`, borderTopColor: CORAL, display: "grid", placeItems: "center" }}><span style={{ fontSize: 22, fontWeight: 700, color: "#2d1810" }}>72%</span></div>
          <span style={{ fontSize: 12, color: "#9a948c" }}>Momentum this week</span>
        </div>
      </P3Frame>
    ),
  },
  {
    id: "p3-work-surfaces",
    name: "Work-surface page shells (reminders / to-do / enquiries / updates)",
    category: "shells",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The standalone work-surface page compositions: WorkQueuePage (titled \"Reminders\" — a Needs-you / Coming-up / On-autopilot header split over AgentRemindersList), AgentTodoPage (own + inbox + internal tasks via AgentTodoList + a ReviewsSection slot), EnquiriesPage (the single triage surface, EnquiriesTriageList in a BloomStage), and AgentCommsPage (titled \"Updates\" — a day-bucket CommsActivityFeed + file snapshots). Representations of the page shells — the inner feeds/lists + empty states have pre-audit entries.",
    keywords: ["work queue", "reminders", "to-do", "enquiries", "updates", "comms", "page shell"],
    sources: [
      { path: "app/agent/work-queue/page.tsx", note: "Reminders page (header split)" },
      { path: "app/agent/to-do/page.tsx", note: "to-do page + ReviewsSection" },
      { path: "app/agent/enquiries/page.tsx", note: "enquiries triage page" },
      { path: "app/agent/comms/page.tsx", note: "Updates (day-bucket feed)" },
    ],
    variants: [
      { id: "reminders", label: "Reminders (work-queue)", render: () => <P3Frame note="Representation of WorkQueuePage — Needs-you / Coming-up / On-autopilot split over AgentRemindersList (pre-audit entry)."><div style={{ padding: 14, display: "grid", gap: 10 }}><div style={{ display: "flex", gap: 10 }}>{[["Needs you", "4"], ["Coming up", "9"], ["On autopilot", "23"]].map(([k, v]) => <div key={k} style={{ flex: 1, border: "1px solid rgba(23,23,30,0.1)", borderRadius: 12, padding: "10px 12px" }}><div style={{ fontSize: 17, fontWeight: 700, color: "#2d1810" }}>{v}</div><div style={{ fontSize: 11, color: "#9a948c" }}>{k}</div></div>)}</div>{Array.from({ length: 2 }).map((_, i) => <div key={i} style={cardSkel(52)} />)}</div></P3Frame> },
      { id: "updates", label: "Updates (comms)", render: () => <P3Frame note="Representation of AgentCommsPage — day-bucket CommsActivityFeed with file snapshots (CommsActivityFeed/CommsEmptyState are pre-audit)."><div style={{ padding: 14, display: "grid", gap: 10 }}><span style={LBL}>Today</span>{Array.from({ length: 3 }).map((_, i) => <div key={i} style={{ display: "flex", gap: 10, alignItems: "center" }}><span style={{ width: 8, height: 8, borderRadius: "50%", background: CORAL }} /><Bar w={"80%"} /></div>)}</div></P3Frame> },
    ],
    render: () => <P3Frame note="Representation of the Reminders work-queue page shell."><div style={{ padding: 14, display: "flex", gap: 10 }}>{[["Needs you", "4"], ["Coming up", "9"], ["On autopilot", "23"]].map(([k, v]) => <div key={k} style={{ flex: 1, border: "1px solid rgba(23,23,30,0.1)", borderRadius: 12, padding: "10px 12px" }}><div style={{ fontSize: 17, fontWeight: 700, color: "#2d1810" }}>{v}</div><div style={{ fontSize: 11, color: "#9a948c" }}>{k}</div></div>)}</div></P3Frame>,
  },
  {
    id: "p3-focus",
    name: "Focus (internal comms cockpit)",
    category: "data-heavy",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The internal-staff-only focus cockpit (`/agent/focus`; agency users 404): a two-column layout — FocusClientComms (a weekly touch-quota + per-side act-now with last-email delivery/open status, a bounce flag and an include-automated toggle) and FocusRightRail (open-enquiries + searches-outstanding-longest). Representation.",
    keywords: ["focus", "cockpit", "comms", "touch quota", "internal", "delivery status"],
    sources: [
      { path: "app/agent/focus/page.tsx", note: "internal-only two-column" },
      { path: "components/focus/FocusClientComms.tsx", note: "touch-quota act-now (938 ln)" },
      { path: "components/focus/FocusRightRail.tsx", note: "enquiries + searches rail" },
    ],
    render: () => (
      <P3Frame note="Representation of FocusPage — FocusClientComms (left: weekly touch-quota, act-now per side, delivery/open) + FocusRightRail (right: enquiries + searches). Internal-only.">
        <div style={{ display: "grid", gridTemplateColumns: "1.6fr 1fr", minHeight: 220 }}>
          <div style={{ borderRight: "1px solid rgba(23,23,30,0.08)", padding: 14, display: "grid", gap: 10, alignContent: "start" }}><span style={LBL}>This week&apos;s touches</span>{Array.from({ length: 3 }).map((_, i) => <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 11px", border: "1px solid rgba(23,23,30,0.08)", borderRadius: 10 }}><Bar w={"50%"} /><Button variant="secondary" size="sm">Email</Button></div>)}</div>
          <div style={{ padding: 14, display: "grid", gap: 8, alignContent: "start" }}><span style={LBL}>Needs you</span><Bar w={"80%"} /><Bar w={"70%"} /></div>
        </div>
      </P3Frame>
    ),
  },
  {
    id: "p3-messages-parked",
    name: "MessagesPage (parked WhatsApp reading room)",
    category: "shells",
    status: "not-reviewed",
    conformance: "unknown",
    summary: "PARKED. The standalone cross-file WhatsApp \"reading room\" (`/agent/messages`, WhatsAppInboxView). A hard-coded `PARKED = true` makes the route always `notFound()` and the nav link is removed; the machinery is intact (revive by removing the notFound). Catalogued as a parked surface for the record (no lifecycle decision).",
    keywords: ["messages", "whatsapp", "inbox", "reading room", "parked"],
    sources: [{ path: "app/agent/messages/page.tsx", note: "PARKED=true → notFound; WhatsAppInboxView intact" }],
    render: () => (
      <P3Frame note="Representation of the PARKED MessagesPage — a cross-file WhatsApp reading room (WhatsAppInboxView), currently notFound()'d via PARKED=true. Catalogued for the record.">
        <div style={{ padding: 18, display: "grid", gap: 10, placeItems: "center" }}>
          <ChatCircleII size={26} weight="regular" color="#9a948c" />
          <span style={{ fontSize: 13.5, fontWeight: 650, color: "#2d1810" }}>WhatsApp reading room</span>
          <span style={{ fontSize: 11.5, fontWeight: 600, color: "#6b6560", background: "rgba(23,23,30,0.06)", borderRadius: 999, padding: "4px 10px" }}>Parked · route disabled</span>
        </div>
      </P3Frame>
    ),
  },
];

// ── P3E — Automated-emails cockpit ──────────────────────────────────────────

const P3E_ENTRIES: ComponentEntry[] = [
  {
    id: "p3-auto-emails-cockpit",
    name: "Automated-emails cockpit (shell + panels + 5 tabs)",
    category: "data-heavy",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The automated-emails page (`/agent/automated-emails`): a role-scoped server shell with header panels (AutomationBanner + NeedsAttentionPanel + SendingTodayPanel + AutomationCoveragePanel + AutomationActivityPanel) over AutomatedEmailsListView — a 5-tab client host (By sale [BySaleView cockpit, internal default], Schedule/Outbox, History 30d, Problems, Insights [FilesView + ChasePerformanceView + EmailHealthView]) with rows opening EmailDetailDrawer, a search/filter toolbar and CSV export. Representations. (The AUTOEMAILS pre-audit entries cover the email-family rows + activity chart.)",
    keywords: ["automated emails", "cockpit", "by sale", "outbox", "schedule", "insights", "tabs"],
    sources: [
      { path: "app/agent/automated-emails/page.tsx", note: "server shell + header panels" },
      { path: "app/agent/automated-emails/AutomatedEmailsListView.tsx", note: "5-tab client host (By sale cockpit)" },
    ],
    variants: [
      { id: "shell", label: "Shell + header panels", render: () => <P3Frame note="Representation of the automated-emails shell — AutomationBanner + NeedsAttention / SendingToday / Coverage / Activity panels."><div style={{ padding: 14, display: "grid", gap: 10 }}><div style={{ padding: "10px 12px", borderRadius: 10, background: "rgba(47,158,99,0.08)", border: "1px solid rgba(47,158,99,0.25)", fontSize: 12.5, color: "#1F6E47" }}>Automation is on · 23 emails queued this week</div><div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 8 }}>{["Needs attention", "Sending today", "Coverage", "Activity"].map((p) => <div key={p} style={{ ...cardSkel(56), display: "grid", placeItems: "center" }}><span style={{ fontSize: 10.5, color: "#9a948c" }}>{p}</span></div>)}</div></div></P3Frame> },
      { id: "by-sale", label: "By sale cockpit", render: () => <P3Frame note="Representation of BySaleView — the per-sale automated-email cockpit (internal default landing tab)."><div style={{ padding: 14, display: "grid", gap: 10 }}><div style={{ display: "flex", gap: 6 }}>{["By sale", "Outbox", "History", "Problems", "Insights"].map((t, i) => <span key={t} style={{ fontSize: 11.5, fontWeight: 600, padding: "5px 10px", borderRadius: 8, background: i === 0 ? "rgba(255,107,74,0.1)" : "transparent", color: i === 0 ? CORAL : "#9a948c" }}>{t}</span>)}</div>{Array.from({ length: 3 }).map((_, i) => <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "11px 12px", border: "1px solid rgba(23,23,30,0.08)", borderRadius: 10 }}><div><Bar w={140} /><div style={{ height: 5 }} /><Bar w={90} c="rgba(23,23,30,0.08)" /></div><span style={{ fontSize: 11.5, color: "#9a948c" }}>3 queued</span></div>)}</div></P3Frame> },
    ],
    render: () => <P3Frame note="Representation of the automated-emails cockpit (By sale tab)."><div style={{ padding: 14, display: "flex", gap: 6 }}>{["By sale", "Outbox", "History", "Problems", "Insights"].map((t, i) => <span key={t} style={{ fontSize: 11.5, fontWeight: 600, padding: "5px 10px", borderRadius: 8, background: i === 0 ? "rgba(255,107,74,0.1)" : "transparent", color: i === 0 ? CORAL : "#9a948c" }}>{t}</span>)}</div></P3Frame>,
  },
];

// ── P3F — Partners + Solicitors ─────────────────────────────────────────────

const P3F_ENTRIES: ComponentEntry[] = [
  {
    id: "p3-partners-directory",
    name: "PartnersDirectory (conveyancers + brokers)",
    category: "data-heavy",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The partners directory (`/agent/partners`): a conveyancer + broker directory with client-side search, sort (name / most-active / fastest-exchange), an active-files filter, per-firm intel and an income column gated via showIncome (internal admin-powers / director). Representation (props-driven but income/scope-gated server data). Note: `/agent/solicitors` is only a redirect here.",
    keywords: ["partners", "directory", "conveyancer", "broker", "solicitor", "income", "sort"],
    sources: [
      { path: "components/agent/PartnersDirectory.tsx", note: "directory, search/sort/filter, income gating" },
      { path: "app/agent/solicitors/page.tsx", note: "redirect → /agent/partners (no standalone UI)" },
    ],
    render: () => (
      <P3Frame note="Representation of PartnersDirectory — conveyancer/broker directory with search, sort and an income column (director/admin-powers gated).">
        <div style={{ padding: 14, display: "grid", gap: 10 }}>
          <div style={{ display: "flex", gap: 8 }}><div style={{ ...cardSkel(34), flex: 1 }} /><span style={{ fontSize: 12, fontWeight: 600, color: "#6b6560", padding: "7px 10px" }}>Most active ▾</span></div>
          {["Hartley & Co Solicitors", "Meridian Conveyancing", "Brightwell Mortgages"].map((n) => <div key={n} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "11px 12px", border: "1px solid rgba(23,23,30,0.08)", borderRadius: 10 }}><div style={{ display: "flex", gap: 10, alignItems: "center" }}><div style={{ width: 34, height: 34, borderRadius: 8, background: "rgba(255,107,74,0.1)" }} /><div><div style={{ fontSize: 13, fontWeight: 650, color: "#2d1810" }}>{n}</div><div style={{ fontSize: 11.5, color: "#9a948c" }}>6 active · avg 10w to exchange</div></div></div><span style={{ fontSize: 12.5, fontWeight: 600, color: "#2d1810" }}>£1,250</span></div>)}
        </div>
      </P3Frame>
    ),
  },
  {
    id: "p3-partners-onboarding",
    name: "Partners — empty-state onboarding + popup + VAT toggle",
    category: "empty-error",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The partners director onboarding: PartnersEmptyState (a gradient hero + HeroArt + glass PartnerCards that fill in as a broker/solicitor is added, with an add-flow popup in chooser/broker/solicitor modes), the PartnerPopup shell (centred card on desktop / animated bottom-sheet on mobile, portalled + theme-stamped), and the VatToggle (+VAT / inc-VAT referral-fee toggle with stroke-draw ticks). Representation.",
    keywords: ["partners", "empty state", "onboarding", "popup", "bottom sheet", "vat toggle", "referral fee"],
    sources: [
      { path: "components/agent/partners/PartnersEmptyState.tsx", note: "onboarding hero + add-flow" },
      { path: "components/agent/partners/PartnerPopup.tsx", note: "card/bottom-sheet shell" },
      { path: "components/agent/partners/VatToggle.tsx", note: "+VAT/inc-VAT toggle" },
    ],
    render: () => (
      <P3Frame note="Representation of PartnersEmptyState (hero + fill-in PartnerCards + add-flow popup), PartnerPopup shell, and the VatToggle.">
        <div style={{ padding: 20, display: "grid", gap: 12, placeItems: "center", background: "linear-gradient(135deg,#fff,#fdf4f1)" }}>
          <UsersThree size={30} weight="regular" color={CORAL} />
          <span style={{ fontSize: 15, fontWeight: 700, color: "#2d1810" }}>Add your trusted partners</span>
          <span style={{ fontSize: 12.5, color: "#9a948c", textAlign: "center", maxWidth: 320 }}>Recommend a solicitor or broker and we&apos;ll surface them on new sales.</span>
          <div style={{ display: "flex", gap: 10 }}><Button variant="primary" size="sm" style={coralBtn}>Add a solicitor</Button><Button variant="secondary" size="sm">Add a broker</Button></div>
        </div>
      </P3Frame>
    ),
  },
  {
    id: "p3-partner-detail",
    name: "Partner firm detail — solicitor profile / broker layout",
    category: "data-heavy",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The partner firm detail (`/agent/partners/[kind]/[id]`): for a solicitor, SolicitorProfileView (masthead, performance strip, metrics, activity feed, firm note, recommended toggle + referral fee, contacts, files; with canManageFirm / income / insufficient-data variants); for a broker, a distinct inline layout (icon-tile header, StatTile / StatusPill, contacts + files lists). Representation.",
    keywords: ["partner", "solicitor", "broker", "firm detail", "profile", "performance", "metrics"],
    sources: [
      { path: "components/agent/partners/SolicitorProfileView.tsx", note: "solicitor firm detail" },
      { path: "app/agent/partners/[kind]/[id]/page.tsx", note: "detail router (broker = distinct inline layout)" },
    ],
    render: () => (
      <P3Frame note="Representation of SolicitorProfileView — masthead + performance strip + metrics + contacts/files + recommended toggle & fee. Broker kind renders a distinct inline layout.">
        <div style={{ padding: 16, display: "grid", gap: 12 }}>
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}><div style={{ width: 48, height: 48, borderRadius: 12, background: "rgba(255,107,74,0.12)" }} /><div><div style={{ fontSize: 16, fontWeight: 700, color: "#2d1810" }}>Hartley &amp; Co Solicitors</div><div style={{ fontSize: 12, color: "#9a948c" }}>Recommended · 1.25% referral + VAT</div></div></div>
          <div style={{ display: "flex", gap: 10 }}>{[["Active", "6"], ["Avg exchange", "10w"], ["On-time", "88%"]].map(([k, v]) => <div key={k} style={{ flex: 1, border: "1px solid rgba(23,23,30,0.08)", borderRadius: 10, padding: "8px 10px" }}><div style={{ fontSize: 15, fontWeight: 700, color: "#2d1810" }}>{v}</div><div style={{ fontSize: 10.5, color: "#9a948c" }}>{k}</div></div>)}</div>
        </div>
      </P3Frame>
    ),
  },
  {
    id: "p3-partner-settings",
    name: "Partner settings — recommended solicitors + preferred broker",
    category: "forms",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The director partner-settings cards: RecommendedSolicitorsSettings (manage recommended solicitors), PreferredBrokerSettings (+ the exported BrokerForm reused by the empty state), and AddSolicitorForm (add/edit a recommended solicitor — loads firm handlers via a server action, add-new-firm vs existing, edit mode locks the firm). Representation.",
    keywords: ["partners", "settings", "recommended solicitors", "preferred broker", "add solicitor", "form"],
    sources: [
      { path: "components/agent/RecommendedSolicitorsSettings.tsx", note: "recommended solicitors settings" },
      { path: "components/agent/PreferredBrokerSettings.tsx", note: "preferred broker + BrokerForm" },
      { path: "components/agent/partners/AddSolicitorForm.tsx", note: "add/edit recommended solicitor" },
    ],
    render: () => (
      <P3Frame note="Representation of RecommendedSolicitorsSettings + PreferredBrokerSettings (+ BrokerForm) + AddSolicitorForm.">
        <div style={{ padding: 16, display: "grid", gap: 12 }}>
          <span style={LBL}>Recommended solicitor</span>
          <div style={{ display: "grid", gap: 8 }}><div style={{ display: "grid", gap: 5 }}><span style={{ fontSize: 12, color: "#6b6560" }}>Firm</span><div style={cardSkel(38)} /></div><div style={{ display: "grid", gap: 5 }}><span style={{ fontSize: 12, color: "#6b6560" }}>Referral fee</span><div style={cardSkel(38)} /></div></div>
        </div>
      </P3Frame>
    ),
  },
];

// ── P3G — Clients + Agency detail (progression business) ────────────────────

const P3G_ENTRIES: ComponentEntry[] = [
  {
    id: "p3-clients-workspace",
    name: "Clients workspace + empty state + requests",
    category: "data-heavy",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The progression-business clients landing (`/agent/clients`, flag + owner gated): ClientsWorkspace (the populated roster — growth header, totals bar, clickable per-agency rows with logo/people/active-pipeline-exchanged/status, an archived RemovedRow with reinstate, an add-client modal), ClientsEmptyState (owner onboarding — add-new vs connect-existing with a decorative roster), SentRequestsList (outgoing connect requests) and NetworkRequestInbox (incoming connection requests). Representations.",
    keywords: ["clients", "progression", "roster", "agency", "connect", "requests", "empty state"],
    sources: [
      { path: "components/progression/ClientsWorkspace.tsx", note: "populated roster" },
      { path: "components/progression/ClientsEmptyState.tsx", note: "owner onboarding" },
      { path: "components/progression/SentRequestsList.tsx", note: "outgoing requests" },
      { path: "components/progression/NetworkRequestInbox.tsx", note: "incoming requests" },
    ],
    variants: [
      { id: "workspace", label: "ClientsWorkspace", render: () => <P3Frame note="Representation of ClientsWorkspace — per-agency roster rows with people + active/pipeline/exchanged + status."><div style={{ padding: 14, display: "grid", gap: 10 }}>{["Riverside Estates", "Oakfield Residential"].map((n) => <div key={n} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px", border: "1px solid rgba(23,23,30,0.08)", borderRadius: 12 }}><div style={{ display: "flex", gap: 11, alignItems: "center" }}><AgencyMeshMark name={n} size={40} /><div><div style={{ fontSize: 13.5, fontWeight: 650, color: "#2d1810" }}>{n}</div><div style={{ fontSize: 11.5, color: "#9a948c" }}>4 people · 9 active · 3 exchanged</div></div></div><Pill tone="success" size="sm" glass>Active</Pill></div>)}</div></P3Frame> },
      { id: "empty", label: "ClientsEmptyState", render: () => <P3Frame note="Representation of ClientsEmptyState — owner onboarding, add-new vs connect-existing."><div style={{ padding: 20, display: "grid", gap: 12, placeItems: "center" }}><BuildingsI size={28} weight="regular" color={CORAL} /><span style={{ fontSize: 15, fontWeight: 700, color: "#2d1810" }}>Add your first client agency</span><div style={{ display: "flex", gap: 10 }}><Button variant="primary" size="sm" style={coralBtn}>Add new</Button><Button variant="secondary" size="sm">Connect existing</Button></div></div></P3Frame> },
    ],
    render: () => <P3Frame note="Representation of ClientsWorkspace roster."><div style={{ padding: 14 }}><div style={{ display: "flex", gap: 11, alignItems: "center", padding: 12, border: "1px solid rgba(23,23,30,0.08)", borderRadius: 12 }}><AgencyMeshMark name="Riverside Estates" size={40} /><div><div style={{ fontSize: 13.5, fontWeight: 650, color: "#2d1810" }}>Riverside Estates</div><div style={{ fontSize: 11.5, color: "#9a948c" }}>4 people · 9 active</div></div></div></div></P3Frame>,
  },
  {
    id: "p3-agency-mesh-mark",
    name: "AgencyMeshMark (logo placeholder)",
    category: "identity",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The deterministic initials-over-mesh-gradient logo placeholder used for client agencies without an uploaded logo — a theme-aware canvas seeded by the agency name. Mounts the REAL component (variants by name).",
    keywords: ["agency", "logo", "placeholder", "mesh", "initials", "canvas", "avatar"],
    sources: [{ path: "components/progression/AgencyMeshMark.tsx", note: "real component" }],
    render: () => (
      <Stage width={320}><div style={{ display: "flex", gap: 14, justifyContent: "center", alignItems: "center" }}>{["Riverside Estates", "Oakfield Residential", "Beacon Homes"].map((n) => <div key={n} style={{ display: "grid", gap: 6, justifyItems: "center" }}><AgencyMeshMark name={n} size={52} /><span style={{ fontSize: 10, color: "#9a948c" }}>{n}</span></div>)}</div></Stage>
    ),
  },
  {
    id: "p3-agency-workspace",
    name: "Agency detail workspace (Overview / Branding / Sales / People / Access)",
    category: "data-heavy",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "One client agency's workspace (`/agent/clients/[agencyId]`, flag + owner + link gated): AgencyWorkspace with tabs Overview / Branding / Sales / People / Access, plus ClientOverview (metrics, live service/portal flag toggles, recent sales, a setup checklist embedding FeeEngine), ClientPeople (team roster rows with a per-row RowActionsMenu lifecycle), BusinessSalesActions (add / bring-in sale with a readiness gate) and BringInSaleDrawer (import-existing-sale via ReconcileMilestonePicker). Representations.",
    keywords: ["agency detail", "client", "workspace", "overview", "branding", "sales", "people", "fee engine"],
    sources: [
      { path: "components/progression/AgencyWorkspace.tsx", note: "tabbed workspace" },
      { path: "components/progression/ClientOverview.tsx", note: "overview + FeeEngine + checklist" },
      { path: "components/progression/ClientPeople.tsx", note: "people roster + RowActionsMenu" },
      { path: "components/progression/FeeEngine.tsx", note: "per-client charging config" },
      { path: "components/progression/BusinessSalesActions.tsx", note: "add / bring-in sale" },
      { path: "components/progression/BringInSaleDrawer.tsx", note: "import existing sale + ReconcileMilestonePicker" },
    ],
    render: () => (
      <P3Frame note="Representation of AgencyWorkspace — tabbed (Overview/Branding/Sales/People/Access); Overview shows metrics + live toggles + recent sales + setup checklist (FeeEngine); People uses RowActionsMenu lifecycle.">
        <div style={{ padding: 14, display: "grid", gap: 12 }}>
          <div style={{ display: "flex", gap: 6 }}>{["Overview", "Branding", "Sales", "People", "Access"].map((t, i) => <span key={t} style={{ fontSize: 11.5, fontWeight: 600, padding: "5px 10px", borderRadius: 8, background: i === 0 ? "rgba(255,107,74,0.1)" : "transparent", color: i === 0 ? CORAL : "#9a948c" }}>{t}</span>)}</div>
          <div style={{ display: "flex", gap: 10 }}>{[["Active", "9"], ["Pipeline", "£54k"], ["Exchanged", "3"]].map(([k, v]) => <div key={k} style={{ flex: 1, border: "1px solid rgba(23,23,30,0.08)", borderRadius: 10, padding: "9px 11px" }}><div style={{ fontSize: 16, fontWeight: 700, color: "#2d1810" }}>{v}</div><div style={{ fontSize: 10.5, color: "#9a948c" }}>{k}</div></div>)}</div>
          <div style={cardSkel(60)} />
        </div>
      </P3Frame>
    ),
  },
];

// ── P3H — Analytics + What's New + Progressor Network (audit-only) ───────────

const P3H_ENTRIES: ComponentEntry[] = [
  {
    id: "p3-analytics",
    name: "Analytics (dashboard + preview alternate)",
    category: "data-heavy",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The analytics page (`/agent/analytics`, director / internal / business-owner variants, ?user=/?period= drilldown, CSV export): AnalyticsClientShell (the populated dashboard — period tabs, stat cards, charts, a submission funnel, a speed gauge, KPI sparklines, files-at-risk, missing-fees, sales + progression leaderboards), AnalyticsEmptyState (agency vs progressor onboarding; a demo card behind SHOW_DEMO_ANALYTICS=false) and AnalyticsFilterClient (team-member filter). PLUS AnalyticsPreviewPage (`/agent/analytics-preview`) — a DISTINCT alternate analytics implementation (fully inline). Representations.",
    keywords: ["analytics", "dashboard", "charts", "funnel", "leaderboard", "sparkline", "preview", "alternate"],
    sources: [
      { path: "components/agent/AnalyticsClientShell.tsx", note: "populated dashboard orchestrator" },
      { path: "components/analytics/AnalyticsEmptyState.tsx", note: "onboarding + hidden demo card" },
      { path: "components/agent/AnalyticsFilterClient.tsx", note: "team-member filter" },
      { path: "app/agent/analytics-preview/page.tsx", note: "DISTINCT alternate analytics (inline)" },
    ],
    variants: [
      { id: "dashboard", label: "AnalyticsClientShell", render: () => <P3Frame note="Representation of AnalyticsClientShell — period tabs, stat cards, charts, funnel, speed gauge, KPI sparklines, leaderboards."><div style={{ padding: 14, display: "grid", gap: 12 }}><div style={{ display: "flex", gap: 6 }}>{["7d", "30d", "90d", "Year"].map((t, i) => <span key={t} style={{ fontSize: 11.5, fontWeight: 600, padding: "4px 11px", borderRadius: 999, background: i === 1 ? CORAL : "rgba(23,23,30,0.06)", color: i === 1 ? "#fff" : "#9a948c" }}>{t}</span>)}</div><div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 8 }}>{Array.from({ length: 4 }).map((_, i) => <div key={i} style={cardSkel(60)} />)}</div><svg viewBox="0 0 300 70" width="100%" height="80" preserveAspectRatio="none"><path d="M0 60 L60 40 L120 48 L180 24 L240 30 L300 14" fill="none" stroke={CORAL} strokeWidth="2" /></svg></div></P3Frame> },
      { id: "preview-alt", label: "AnalyticsPreviewPage (alternate)", render: () => <P3Frame note="Representation of the DISTINCT /agent/analytics-preview — its own inline StatCards, period tabs, volume/monthly charts, solicitor-performance + missing-fee lists."><div style={{ padding: 14, display: "grid", gap: 10 }}><div style={{ display: "flex", gap: 10 }}>{[["Exchanged", "14"], ["Avg fee", "£1.2k"], ["Speed", "11w"]].map(([k, v]) => <div key={k} style={{ flex: 1, textAlign: "center" }}><div style={{ fontSize: 17, fontWeight: 700, color: "#2d1810" }}>{v}</div><div style={{ fontSize: 10.5, color: "#9a948c" }}>{k}</div></div>)}</div><div style={cardSkel(70)} /></div></P3Frame> },
    ],
    render: () => <P3Frame note="Representation of AnalyticsClientShell dashboard."><div style={{ padding: 14, display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 8 }}>{Array.from({ length: 4 }).map((_, i) => <div key={i} style={cardSkel(60)} />)}</div></P3Frame>,
  },
  {
    id: "p3-whats-new",
    name: "What's New (product feed)",
    category: "cards",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The agent product-updates feed (`/agent/whats-new`, audience-scoped, 404 when none published): WhatsNewFeed (read-only cards — a category chip new_feature / improvement / moved, title, line, date, optional screenshot) and MarkWhatsNewSeen (an on-mount effect clearing the unread dot). Representation. Authoring (PlatformUpdatesManager) lives in the Command Centre — out of the agent scope — and `/agent/updates` does not exist.",
    keywords: ["whats new", "product updates", "feed", "changelog", "category chip", "platform updates"],
    sources: [
      { path: "components/whats-new/WhatsNewFeed.tsx", note: "read-only feed cards" },
      { path: "components/whats-new/MarkWhatsNewSeen.tsx", note: "on-mount clears unread dot" },
    ],
    render: () => (
      <P3Frame note="Representation of WhatsNewFeed — read-only product-update cards (category chip + title + line + date). Authoring is Command-Centre (out of scope).">
        <div style={{ padding: 14, display: "grid", gap: 10 }}>
          {[["New feature", "Completions workspace", "#2F9E63"], ["Improvement", "Faster file loads", "#2160a0"], ["Moved", "Reminders now under Work queue", "#8a5a05"]].map(([tag, title, c]) => (
            <div key={title as string} style={{ padding: "12px 14px", border: "1px solid rgba(23,23,30,0.08)", borderRadius: 12, display: "grid", gap: 5 }}>
              <span style={{ alignSelf: "start", fontSize: 10.5, fontWeight: 700, color: c as string, background: `${c}1a`, borderRadius: 999, padding: "2px 9px" }}>{tag}</span>
              <span style={{ fontSize: 13.5, fontWeight: 650, color: "#2d1810" }}>{title}</span>
              <span style={{ fontSize: 12, color: "#9a948c" }}>A short line describing the update. · 20 Nov</span>
            </div>
          ))}
        </div>
      </P3Frame>
    ),
  },
  {
    id: "p3-progressor-network",
    name: "Progressor Network marketplace (AUDIT-ONLY — in-flight)",
    category: "data-heavy",
    status: "not-reviewed",
    conformance: "unknown",
    summary: "AUDIT-ONLY SNAPSHOT (in active concurrent development in another session — see §10). The founder-gated marketplace (`/agent/progressor-network`, isFounderEmail): ProgressorNetwork (tabs Discover / My progressors / Introductions, search + specialism/availability filters + sort, card grid, in-page storefront, connect + assign modals), with ProgressorCard, ConnectedProgressorCard, ProgressorStorefront, ProgressorProfileDrawer, NetworkConnectModal, AssignSaleModal (hand a sale via switchServiceTypeAction), NetworkValueStrip, HowItWorksRail, plus the connect-flow preview set. Representation; NOT mounted and NOT modified. Will need a catalogue refresh once the marketplace work lands.",
    keywords: ["progressor network", "marketplace", "discover", "connect", "storefront", "hand over", "founder", "in-flight"],
    sources: [
      { path: "components/agent/progressor-network/ProgressorNetwork.tsx", note: "orchestrator (in-flight — do not modify)" },
      { path: "components/agent/progressor-network/ProgressorCard.tsx", note: "discover card" },
      { path: "components/agent/progressor-network/ProgressorStorefront.tsx", note: "storefront (Overview/Performance)" },
      { path: "components/agent/progressor-network/AssignSaleModal.tsx", note: "hand-over-sale (switchServiceTypeAction)" },
    ],
    render: () => (
      <P3Frame note="AUDIT-ONLY representation of the in-flight Progressor Network marketplace (founder-gated). Snapshot recorded in manifest §10; NOT mounted, NOT modified; needs a refresh once the concurrent work lands.">
        <div style={{ padding: 14, display: "grid", gap: 12 }}>
          <div style={{ display: "flex", gap: 6 }}>{["Discover", "My progressors", "Introductions"].map((t, i) => <span key={t} style={{ fontSize: 11.5, fontWeight: 600, padding: "5px 10px", borderRadius: 999, background: i === 0 ? CORAL : "rgba(23,23,30,0.06)", color: i === 0 ? "#fff" : "#9a948c" }}>{t}</span>)}</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>{["Annalise Progression", "Meridian Move"].map((n) => <div key={n} style={{ border: "1px solid rgba(23,23,30,0.08)", borderRadius: 12, padding: 12, display: "grid", gap: 7 }}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><span style={{ fontSize: 13, fontWeight: 650, color: "#2d1810" }}>{n}</span><Pill tone="success" size="sm" glass>Open</Pill></div><div style={{ display: "flex", gap: 8 }}>{["Leasehold", "New build"].map((s) => <span key={s} style={{ fontSize: 10.5, color: "#6b6560", background: "rgba(23,23,30,0.05)", borderRadius: 6, padding: "2px 7px" }}>{s}</span>)}</div><Button variant="primary" size="sm" style={coralBtn}>Connect</Button></div>)}</div>
        </div>
      </P3Frame>
    ),
  },
];

// ── Phase 4 — auth / onboarding residuals ───────────────────────────────────

function ClaimPwToggleDemo() {
  const [shown, setShown] = useState(false);
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
      <span style={{ fontSize: 13, color: "#2d1810", fontFamily: "monospace" }}>{shown ? "hunter2!" : "••••••••"}</span>
      <ClaimPasswordToggle shown={shown} onToggle={() => setShown((v) => !v)} />
    </span>
  );
}

const P4_ENTRIES: ComponentEntry[] = [
  {
    id: "p4-password-reset",
    name: "Password reset — forgot + reset forms",
    category: "authentication",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The password-reset flow (SIGNED-OFF as a flow; the page-level forms catalogued here): the forgot-password request form (email → \"check your inbox\") and the reset-password form (new + confirm with the PasswordStrength meter, token-expiry + mismatch validation, success → sign-in). Both are inline page forms; representations with their states.",
    keywords: ["password", "reset", "forgot", "email", "token", "strength", "validation", "auth"],
    sources: [
      { path: "app/forgot-password/page.tsx", note: "request form (inline)" },
      { path: "app/reset-password/page.tsx", note: "reset form + PasswordStrength (inline)" },
    ],
    variants: [
      { id: "forgot", label: "Forgot (request)", render: () => <Stage width={360}><div style={{ display: "grid", gap: 12 }}><div style={{ display: "grid", gap: 4 }}><span style={{ fontSize: 20, fontWeight: 700, color: "#20242E" }}>Reset your password</span><span style={{ fontSize: 13.5, color: "rgba(45,24,16,0.55)" }}>We&apos;ll email you a secure link.</span></div><LabelInput label="Email address" value="jordan@example-estates.co.uk" onChange={() => {}} /><Button variant="primary" size="lg" style={coralBtn}>Send reset link</Button></div></Stage> },
      { id: "reset", label: "Reset (new password)", render: () => <Stage width={360}><div style={{ display: "grid", gap: 12 }}><div style={{ display: "grid", gap: 4 }}><span style={{ fontSize: 20, fontWeight: 700, color: "#20242E" }}>Choose a new password</span></div><LabelInput label="New password" type="password" value="hunter2hunter2" onChange={() => {}} /><div style={{ display: "flex", gap: 4 }}>{[0, 1, 2, 3].map((i) => <span key={i} style={{ flex: 1, height: 5, borderRadius: 3, background: i < 3 ? "#2F9E63" : "rgba(23,23,30,0.12)" }} />)}</div><span style={{ fontSize: 12, color: "#2F9E63", fontWeight: 600 }}>Strong</span><Button variant="primary" size="lg" style={coralBtn}>Set password &amp; sign in</Button></div></Stage> },
    ],
    render: () => <Stage width={360}><div style={{ display: "grid", gap: 12 }}><span style={{ fontSize: 20, fontWeight: 700, color: "#20242E" }}>Reset your password</span><LabelInput label="Email address" value="jordan@example-estates.co.uk" onChange={() => {}} /><Button variant="primary" size="lg" style={coralBtn}>Send reset link</Button></div></Stage>,
  },
  {
    id: "p4-invite-acceptance",
    name: "Invitation acceptance (director + negotiator)",
    category: "onboarding",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The invitation-acceptance flow (SIGNED-OFF as a flow; the distinct landing + password-signup surfaces catalogued here): the director invite (InvitationLandingClient → InvitedPasswordSignupForm) and the separate negotiator invite (NegotiatorInvitationLandingClient → NegotiatorPasswordForm / InvitedNegotiatorPasswordSignupForm). A landing card (who invited you, to which agency) → set-a-password signup. Representations with director vs negotiator variants (the two are parallel implementations).",
    keywords: ["invite", "invitation", "accept", "director", "negotiator", "password signup", "onboarding"],
    sources: [
      { path: "app/invite/[token]/InvitationLandingClient.tsx", note: "director invite landing" },
      { path: "app/invite/[token]/password/InvitedPasswordSignupForm.tsx", note: "director password signup" },
      { path: "app/invite-negotiator/[token]/NegotiatorInvitationLandingClient.tsx", note: "negotiator invite landing (parallel impl)" },
      { path: "app/invite-negotiator/[token]/password/InvitedNegotiatorPasswordSignupForm.tsx", note: "negotiator password signup" },
    ],
    variants: [
      { id: "landing", label: "Invite landing", render: () => <Stage width={380}><div style={{ display: "grid", gap: 14, placeItems: "center", textAlign: "center" }}><UserAvatar user={{ name: "Jordan Fisher", image: null }} size={56} /><div><div style={{ fontSize: 17, fontWeight: 700, color: "#20242E" }}>Jordan Fisher invited you</div><div style={{ fontSize: 13.5, color: "rgba(45,24,16,0.6)" }}>Join Example Estates on Sales Progressor</div></div><Button variant="primary" size="lg" style={coralBtn}>Accept invitation</Button></div></Stage> },
      { id: "signup", label: "Set a password", render: () => <Stage width={360}><div style={{ display: "grid", gap: 12 }}><span style={{ fontSize: 18, fontWeight: 700, color: "#20242E" }}>Create your password</span><LabelInput label="Email" value="priya@example-estates.co.uk" onChange={() => {}} locked /><LabelInput label="Password" type="password" value="hunter2hunter2" onChange={() => {}} /><Button variant="primary" size="lg" style={coralBtn}>Create account</Button></div></Stage> },
    ],
    render: () => <Stage width={380}><div style={{ display: "grid", gap: 14, placeItems: "center", textAlign: "center" }}><UserAvatar user={{ name: "Jordan Fisher", image: null }} size={56} /><div style={{ fontSize: 17, fontWeight: 700, color: "#20242E" }}>Jordan Fisher invited you</div><Button variant="primary" size="lg" style={coralBtn}>Accept invitation</Button></div></Stage>,
  },
  {
    id: "p4-move-invite",
    name: "MoveInviteClient (invite-to-move)",
    category: "onboarding",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The invite-to-move acceptance surface (`/move-invite/[token]`, flag-gated MOVE_INVITES_ENABLED): a landing that invites an agent to move their book to a progression business. Representation (token + flag coupled).",
    keywords: ["move invite", "migrate", "onboarding", "token", "flag"],
    sources: [{ path: "app/move-invite/[token]/MoveInviteClient.tsx", note: "invite-to-move landing (representation)" }],
    render: () => <Stage width={380}><div style={{ display: "grid", gap: 12, placeItems: "center", textAlign: "center" }}><ArrowsClockwise size={30} weight="regular" color={CORAL} /><div style={{ fontSize: 17, fontWeight: 700, color: "#20242E" }}>Bring your sales across</div><div style={{ fontSize: 13.5, color: "rgba(45,24,16,0.6)" }}>Progress &amp; Co invited you to move your book to Sales Progressor.</div><Button variant="primary" size="lg" style={coralBtn}>Get started</Button></div></Stage>,
  },
  {
    id: "p4-claim-flow",
    name: "Claim flow (bespoke first-run arc)",
    category: "onboarding",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The bespoke claim first-run arc (`/claim/*`: landing / confirm / login / signup / decline) — a dedicated onboarding identity with its own component set: ClaimLogo, ClaimHouseGlyph, ClaimInviteCard (who invited you), ClaimChainLadder (your position in the chain), ClaimCountUp (animated figure), ClaimPasswordToggle (reveal), ClaimCtaButton, and the ClaimConfirmForm / ClaimLoginForm / ClaimSignupForm / ClaimSaleTypeFields forms. The pure identity/controls mount REAL; the token-coupled forms are representations.",
    keywords: ["claim", "first run", "onboarding", "chain ladder", "count up", "password toggle", "bespoke"],
    sources: [
      { path: "components/claim/ClaimLogo.tsx", note: "claim wordmark" },
      { path: "components/claim/ClaimChainLadder.tsx", note: "chain-position ladder" },
      { path: "components/claim/ClaimInviteCard.tsx", note: "inviter card" },
      { path: "components/claim/ClaimSignupForm.tsx", note: "+ ClaimConfirmForm / ClaimLoginForm / ClaimSaleTypeFields forms" },
    ],
    variants: [
      { id: "identity", label: "Claim identity + controls (real)", render: () => <Stage width={360}><div style={{ display: "grid", gap: 16, placeItems: "center" }}><ClaimLogo /><ClaimHouseGlyph /><div style={{ fontSize: 30, fontWeight: 800, color: "#20242E" }}><ClaimCountUp value={485000} /></div><ClaimPwToggleDemo /><ClaimCtaButton href="#">Claim your sale</ClaimCtaButton></div></Stage> },
      { id: "forms", label: "Claim forms (repr)", render: () => <Stage width={360}><div style={{ display: "grid", gap: 12 }}><span style={{ fontSize: 18, fontWeight: 700, color: "#20242E" }}>Confirm your sale</span><LabelInput label="Email" value="buyer@example.com" onChange={() => {}} /><LabelInput label="Password" type="password" value="hunter2hunter2" onChange={() => {}} /><Button variant="primary" size="lg" style={coralBtn}>Confirm &amp; continue</Button></div></Stage> },
    ],
    render: () => <Stage width={360}><div style={{ display: "grid", gap: 16, placeItems: "center" }}><ClaimLogo /><div style={{ fontSize: 30, fontWeight: 800, color: "#20242E" }}><ClaimCountUp value={485000} /></div><ClaimCtaButton href="#">Claim your sale</ClaimCtaButton></div></Stage>,
  },
  {
    id: "p4-setup-2fa",
    name: "SetupTwoFaForm (2FA onboarding)",
    category: "onboarding",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The two-factor setup form used during command-centre onboarding: a QR + secret + 6-digit confirm. Mounts the REAL component via its `preview` prop (which drops the form action + autofocus so it renders without posting to /api/command/setup-2fa).",
    keywords: ["2fa", "two factor", "totp", "setup", "qr", "onboarding", "security"],
    sources: [{ path: "components/auth/SetupTwoFaForm.tsx", note: "real component, preview mode" }],
    render: () => <Stage width={380}><SetupTwoFaForm encryptedSecret="preview-dummy-secret" preview /></Stage>,
  },
  {
    id: "p4-registration-states",
    name: "Registration & submission states",
    category: "registration",
    status: "not-reviewed",
    conformance: "canonical",
    summary: "The cross-auth registration + submission states (SIGNED-OFF register flow; the state treatments catalogued here for comparison): account/role selection (the register step-1 business-type + role choice), pending vs completed registration, and the loading/submitting button states (SSO spinner, submit-in-flight, success). Representations of the states — the register form + its step progress + password strength already have pre-audit entries.",
    keywords: ["registration", "role selection", "account selection", "pending", "completed", "loading", "submission", "states"],
    sources: [
      { path: "app/register/RegisterForm.tsx", note: "role/business-type selection + step progress (pre-audit entries)" },
      { path: "components/login/WarmLoginForm.tsx", note: "SSO spinner + submit-in-flight states (pre-audit)" },
    ],
    variants: [
      { id: "role-select", label: "Role / account selection", render: () => <Stage width={380}><div style={{ display: "grid", gap: 10 }}><span style={LBL}>I am a…</span>{["Estate agency", "Progression business"].map((r, i) => <div key={r} style={{ display: "flex", alignItems: "center", gap: 10, padding: 12, border: i === 0 ? `2px solid ${CORAL}` : "1px solid rgba(23,23,30,0.12)", borderRadius: 12 }}><span style={{ width: 18, height: 18, borderRadius: "50%", border: i === 0 ? `5px solid ${CORAL}` : "2px solid rgba(23,23,30,0.25)" }} /><span style={{ fontSize: 13.5, fontWeight: 600, color: "#20242E" }}>{r}</span></div>)}</div></Stage> },
      { id: "submitting", label: "Submitting / success", render: () => <Stage width={360}><div style={{ display: "grid", gap: 12 }}><Button variant="primary" size="lg" style={coralBtn} loading>Creating your account…</Button><div style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "center", color: "#2F9E63" }}><CheckCircleI size={18} weight="fill" /><span style={{ fontSize: 13.5, fontWeight: 600 }}>Account created</span></div></div></Stage> },
    ],
    render: () => <Stage width={380}><div style={{ display: "grid", gap: 10 }}><span style={LBL}>I am a…</span>{["Estate agency", "Progression business"].map((r, i) => <div key={r} style={{ display: "flex", alignItems: "center", gap: 10, padding: 12, border: i === 0 ? `2px solid ${CORAL}` : "1px solid rgba(23,23,30,0.12)", borderRadius: 12 }}><span style={{ width: 18, height: 18, borderRadius: "50%", border: i === 0 ? `5px solid ${CORAL}` : "2px solid rgba(23,23,30,0.25)" }} /><span style={{ fontSize: 13.5, fontWeight: 600, color: "#20242E" }}>{r}</span></div>)}</div></Stage>,
  },
];

// ── Phase 5 — cross-cutting comparison families ────────────────────────────
// Each entry groups competing implementations side by side for a canonicalisation
// decision. Variants carry their OWN conformance (canonical / reimplementation /
// unknown) + sources, so the established canonical and the competitors stay
// distinguishable. No winner is chosen; the summary documents the differences.

/** A labelled competitor cell for a comparison grid. */
function Cmp({ label, tag, children }: { label: string; tag?: string; children: ReactNode }) {
  return (
    <div style={{ display: "grid", gap: 8, border: "1px solid rgba(23,23,30,0.08)", borderRadius: 12, padding: 14, background: "#fff", alignContent: "start" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{ fontSize: 11.5, fontWeight: 700, color: "#2d1810" }}>{label}</span>
        {tag && <span style={{ fontSize: 9.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", color: "#6b6560", background: "rgba(23,23,30,0.06)", borderRadius: 6, padding: "2px 6px" }}>{tag}</span>}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", minHeight: 40 }}>{children}</div>
    </div>
  );
}
function CmpGrid({ children, cols = 2 }: { children: ReactNode; cols?: number }) {
  return <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))`, gap: 10, width: "100%" }}>{children}</div>;
}

/** Interactive motion comparator — replay a box animation at the app's real
 *  durations/easings so they can be compared directly. */
function MotionComparator() {
  const configs = [
    { label: "Popover (agent-dropdown)", ms: 140, ease: "cubic-bezier(0,0,0.2,1)" },
    { label: "Modal / Drawer in", ms: 240, ease: "cubic-bezier(0.25,0,0,1)" },
    { label: "Bloom (tab load-in)", ms: 520, ease: "cubic-bezier(0.25,0,0,1)" },
    { label: "Recon chip (spring)", ms: 180, ease: "cubic-bezier(0.34,1.56,0.64,1)" },
    { label: "Exchange pop", ms: 240, ease: "cubic-bezier(0.16,1,0.3,1)" },
  ];
  const [tick, setTick] = useState(0);
  return (
    <div style={{ display: "grid", gap: 12, width: "100%" }}>
      <button type="button" onClick={() => setTick((t) => t + 1)} style={{ justifySelf: "start", fontSize: 12.5, fontWeight: 600, color: "#fff", background: CORAL, border: "none", borderRadius: 8, padding: "7px 14px", cursor: "pointer" }}>Replay all</button>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(150px,1fr))", gap: 10 }}>
        {configs.map((c) => (
          <div key={c.label} style={{ border: "1px solid rgba(23,23,30,0.08)", borderRadius: 10, padding: 12, display: "grid", gap: 8, overflow: "hidden" }}>
            <span style={{ fontSize: 11, fontWeight: 600, color: "#2d1810" }}>{c.label}</span>
            <span style={{ fontSize: 10.5, color: "#9a948c", fontFamily: "monospace" }}>{c.ms}ms</span>
            <div key={tick} style={{ width: 28, height: 28, borderRadius: 8, background: CORAL, animation: `sp-cmp-in ${c.ms}ms ${c.ease} both` }} />
          </div>
        ))}
      </div>
      <style>{"@keyframes sp-cmp-in{from{opacity:0;transform:translateY(16px) scale(.85)}to{opacity:1;transform:none}}"}</style>
    </div>
  );
}

const P5_ENTRIES: ComponentEntry[] = [
  {
    id: "cmp-surfaces",
    name: "Card surfaces — GlassCard vs raw glass vs AccountCard vs Card",
    category: "cmp-surfaces",
    status: "not-reviewed",
    conformance: "mixed",
    summary: "COMPARISON. The competing card surfaces. Canonical candidate: GlassCard (the sanctioned DB-pick glass wrapper, ~99 uses, + 30 built-in variants + lens + cs-…). Competitors: raw `.glass-card` class (~119 uses), `.agent-glass*` classes (~239 uses), AccountCard (settings card, ~40 uses), ui/Card (plain). Differences: GlassCard is variant-driven + theme-aware; raw .glass-card/.agent-glass are fixed CSS treatments; AccountCard adds the coral icon-chip header. Protected: the slab-lens optical material + the coral accent (Law 14 amendment). No winner chosen.",
    keywords: ["card", "surface", "glass", "glasscard", "agent-glass", "accountcard", "comparison"],
    sources: [
      { path: "components/glass/GlassCard.tsx", note: "canonical candidate (~99 uses)" },
      { path: "app/styles/glass.css", note: "raw .glass-card (~119) + .agent-glass* (~239)" },
      { path: "components/account/chrome/AccountCard.tsx", note: "settings card (~40)" },
    ],
    variants: [
      { id: "glasscard", label: "GlassCard (v00)", conformance: "canonical", sources: [{ path: "components/glass/GlassCard.tsx" }], render: () => <div style={{ width: 240 }}><GlassCard glassId="cmp-glass" label="GlassCard" defaultVariant="v00" style={{ borderRadius: 14, padding: 16, minHeight: 70 }}><span style={{ fontSize: 12.5, color: "var(--agent-text-muted,#9a8a7f)" }}>Variant-driven glass</span></GlassCard></div> },
      { id: "account-card", label: "AccountCard", conformance: "canonical", sources: [{ path: "components/account/chrome/AccountCard.tsx" }], render: () => <div style={{ width: 300 }}><AccountCard title="AccountCard" subtitle="Settings surface" icon={<UserI size={16} weight="regular" />}><span style={{ fontSize: 12.5, color: "var(--agent-text-muted,#9a8a7f)" }}>Coral icon-chip header</span></AccountCard></div> },
      { id: "raw-glass", label: "raw .glass-card", conformance: "reimplementation", sources: [{ path: "app/styles/glass.css" }], render: () => <div style={{ width: 240, borderRadius: 14, padding: 16, minHeight: 70, background: "rgba(255,255,255,0.72)", backdropFilter: "blur(16px)", border: "1px solid rgba(255,255,255,0.5)", boxShadow: "0 4px 20px rgba(30,20,15,0.08)" }}><span style={{ fontSize: 12.5, color: "#9a8a7f" }}>Fixed CSS treatment (repr)</span></div> },
      { id: "agent-glass", label: ".agent-glass*", conformance: "reimplementation", sources: [{ path: "app/styles/glass.css" }], render: () => <div style={{ width: 240, borderRadius: 14, padding: 16, minHeight: 70, background: "rgba(255,255,255,0.6)", border: "1px solid rgba(23,23,30,0.08)" }}><span style={{ fontSize: 12.5, color: "#9a8a7f" }}>agent-glass (repr)</span></div> },
    ],
    exceptions: [{ title: "Protected look and feel", detail: "The glassy lens effect and the coral accent are protected and shouldn't be changed without sign-off. The glass card's exact glassy settings are stored and driven from our database (see the glass card entry).", scope: "shared" }],
    render: () => <div style={{ width: 240 }}><GlassCard glassId="cmp-glass2" label="GlassCard" defaultVariant="v00" style={{ borderRadius: 14, padding: 16, minHeight: 70 }}><span style={{ fontSize: 12.5, color: "var(--agent-text-muted,#9a8a7f)" }}>GlassCard</span></GlassCard></div>,
  },
  {
    id: "cmp-heroes",
    name: "Empty-state heroes — OnboardingHero vs the hand-rolled heroes",
    category: "cmp-heroes",
    status: "not-reviewed",
    conformance: "mixed",
    summary: "COMPARISON. Canonical candidate: OnboardingHero (the extracted empty-state hero). Competitors: ~14 hand-rolled heroes that pre-date it and still hand-copy the layout — AllFilesEmptyState, ClientsEmptyState, RemindersEmptyState, EnquiriesEmptyState, TodoEmptyState, CommsEmptyState, PartnersEmptyState, ChainsEmptyState, AnalyticsEmptyState, AutoEmailsEmptyState, HubEmptyState, ProgressionOwnerEmptyState… A documented follow-up (\"the 14 heroes migrate onto OnboardingHero\"). Differences: OnboardingHero is parameterised (audience/CTA); the hand-rolled ones bake copy + art. No winner chosen.",
    keywords: ["empty state", "hero", "onboarding", "comparison", "migrate"],
    sources: [
      { path: "components/ui/OnboardingHero.tsx", note: "canonical candidate" },
      { path: "components/transactions/AllFilesEmptyState.tsx", note: "hand-rolled (1 of ~14)" },
    ],
    variants: [
      { id: "onboarding-hero", label: "OnboardingHero", conformance: "canonical", sources: [{ path: "components/ui/OnboardingHero.tsx" }], render: () => <div style={{ width: "100%", maxWidth: 420 }}><OnboardingHero title="Your files will appear here" body="Add your first sale to get started." /></div> },
      { id: "all-files-empty", label: "AllFilesEmptyState (hand-rolled)", conformance: "reimplementation", sources: [{ path: "components/transactions/AllFilesEmptyState.tsx" }], render: () => <div style={{ width: "100%", maxWidth: 420 }}><AllFilesEmptyState audience="agency" /></div> },
    ],
    render: () => <div style={{ width: "100%", maxWidth: 420 }}><OnboardingHero title="Your files will appear here" body="Add your first sale to get started." /></div>,
  },
  {
    id: "cmp-buttons",
    name: "Buttons & actions — arc Button vs token-coral vs bespoke links",
    category: "cmp-buttons",
    status: "not-reviewed",
    conformance: "mixed",
    summary: "COMPARISON. Canonical: the arc Button (primary/secondary/ghost, loading-stays-focusable). Variations: the coral-by-token-override (coralBtn) used for coral primaries app-wide; and the bespoke action-link families — chain-act-link, enq-btn-* (now mostly migrated), agent-btn / agent-btn-ghost-bordered, agent-link. Differences: arc Button is the component; the bespoke ones are CSS-class buttons/links with their own paddings + hover. No winner chosen.",
    keywords: ["button", "action", "arc", "coral", "link", "cta", "comparison"],
    sources: [
      { path: "components/arc/button/button.tsx", note: "canonical" },
      { path: "app/globals.css", note: "agent-btn / agent-link / chain-act-link bespoke classes" },
    ],
    variants: [
      { id: "arc-primary", label: "arc Button (primary/secondary/ghost)", conformance: "canonical", sources: [{ path: "components/arc/button/button.tsx" }], render: () => <><Button variant="primary" size="sm" style={coralBtn}>Primary</Button><Button variant="secondary" size="sm">Secondary</Button><Button variant="ghost" size="sm">Ghost</Button></> },
      { id: "coral-token", label: "coral-by-token-override", conformance: "canonical", sources: [{ path: "components/arc/button/button.tsx" }], render: () => <Button variant="primary" size="sm" style={coralBtn}>Coral primary</Button> },
      { id: "bespoke-link", label: "bespoke action links", conformance: "reimplementation", sources: [{ path: "app/globals.css" }], render: () => <><span style={{ fontSize: 12.5, fontWeight: 600, color: CORAL }}>Open file →</span><span style={{ fontSize: 12.5, fontWeight: 600, color: "#6b6560" }}>Chase agent</span></> },
    ],
    render: () => <Stage width={360}><div style={{ display: "flex", gap: 8 }}><Button variant="primary" size="sm" style={coralBtn}>Primary</Button><Button variant="secondary" size="sm">Secondary</Button><Button variant="ghost" size="sm">Ghost</Button></div></Stage>,
  },
  {
    id: "cmp-icons",
    name: "Iconography — Phosphor vs hand-SVG vs typed glyphs",
    category: "cmp-icons",
    status: "not-reviewed",
    conformance: "mixed",
    summary: "COMPARISON. Canonical: Phosphor icons (regular weight) — the app-wide icon set. Competitors: the icon-shim (a migration shim, reverted in the shim-dirty files), hand-rolled inline SVGs (search magnifiers, carets, house glyphs), and typed text glyphs (↑ ↓ ✓ ✗ ▾ → ×) still scattered in older code (the sign-off audits have been replacing these with Phosphor). Differences: Phosphor is sized/weighted consistently; typed glyphs don't scale/align and can't carry weight. No winner chosen.",
    keywords: ["icon", "phosphor", "svg", "glyph", "typed", "caret", "tick", "comparison"],
    sources: [
      { path: "@phosphor-icons/react", note: "canonical set" },
      { path: "components/icons/ph.tsx", note: "the icon-shim (migration)" },
    ],
    variants: [
      { id: "phosphor", label: "Phosphor (regular)", conformance: "canonical", sources: [{ path: "@phosphor-icons/react" }], render: () => <div style={{ display: "flex", gap: 12, color: "#2d1810" }}><ArrowRight size={18} /><CheckCircleI size={18} /><CaretDown size={18} /><X size={18} /><House size={18} /></div> },
      { id: "typed", label: "typed text glyphs (legacy)", conformance: "reimplementation", sources: [{ path: "various older components" }], render: () => <div style={{ display: "flex", gap: 12, fontSize: 16, color: "#6b6560" }}><span>↑</span><span>↓</span><span>✓</span><span>✗</span><span>▾</span><span>→</span><span>×</span></div> },
    ],
    render: () => <Stage width={320}><div style={{ display: "flex", gap: 12, color: "#2d1810" }}><ArrowRight size={18} /><CheckCircleI size={18} /><CaretDown size={18} /><X size={18} /><House size={18} /></div></Stage>,
  },
  {
    id: "cmp-identity",
    name: "Identity — avatars (Contact/User/Actor/Stack) + AgencyMeshMark",
    category: "cmp-identity",
    status: "not-reviewed",
    conformance: "mixed",
    summary: "COMPARISON. The identity-rendering family: the Avatar set (ContactAvatar, UserAvatar, ActorAvatar, AvatarStack — the canonical identity components), AgencyMeshMark (the deterministic agency-logo placeholder), and ad-hoc initials circles still hand-rolled in a few rows. Differences: the Avatar components resolve photo/default-art/initials consistently + a system bolt for ActorAvatar; AgencyMeshMark is a mesh-gradient canvas for agencies; ad-hoc circles don't share the fallback logic. No winner chosen.",
    keywords: ["avatar", "identity", "user", "contact", "actor", "stack", "mesh", "initials", "comparison"],
    sources: [
      { path: "components/ui/Avatar.tsx", note: "canonical avatar family" },
      { path: "components/progression/AgencyMeshMark.tsx", note: "agency logo placeholder" },
    ],
    variants: [
      { id: "avatars", label: "Avatar family", conformance: "canonical", sources: [{ path: "components/ui/Avatar.tsx" }], render: () => <><ContactAvatar contact={{ name: "Priya Shah", roleType: "vendor" }} size={36} /><UserAvatar user={{ name: "Jordan Fisher", image: null }} size={36} /><AvatarStack people={[{ name: "Jane Vendor", roleType: "vendor" }, { name: "Paul Purchaser", roleType: "purchaser" }, { name: "Sam Agent", roleType: "vendor" }]} size={32} /></> },
      { id: "mesh", label: "AgencyMeshMark", conformance: "canonical", sources: [{ path: "components/progression/AgencyMeshMark.tsx" }], render: () => <><AgencyMeshMark name="Riverside Estates" size={40} /><AgencyMeshMark name="Oakfield Residential" size={40} /></> },
      { id: "initials", label: "ad-hoc initials circle", conformance: "reimplementation", sources: [{ path: "various rows" }], render: () => <span style={{ width: 36, height: 36, borderRadius: "50%", background: CORAL, color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700 }}>JF</span> },
    ],
    render: () => <Stage width={360}><div style={{ display: "flex", gap: 10, alignItems: "center" }}><ContactAvatar contact={{ name: "Priya Shah", roleType: "vendor" }} size={36} /><UserAvatar user={{ name: "Jordan Fisher", image: null }} size={36} /><AgencyMeshMark name="Riverside Estates" size={40} /></div></Stage>,
  },
  {
    id: "cmp-counts",
    name: "Count indicators — CountBadge vs CountPill vs CountChip vs gradient",
    category: "cmp-counts",
    status: "not-reviewed",
    conformance: "mixed",
    summary: "COMPARISON. The count-indicator family: CountBadge (the canonical tab/status count), CountPill (a pill-shaped count), CountChip (the chain \"N links\" icon+count chip), and the older coral-gradient badge (de-tinted to CountBadge in the sign-off audits). Differences: shape (badge vs pill vs chip), whether an icon is carried, and tinted-fill vs outline. No winner chosen.",
    keywords: ["count", "badge", "pill", "chip", "indicator", "comparison"],
    sources: [
      { path: "components/ui/CountBadge.tsx", note: "canonical" },
      { path: "components/ui/CountPill.tsx", note: "pill count" },
      { path: "components/ui/CountChip.tsx", note: "icon+count chip" },
    ],
    variants: [
      { id: "count-badge", label: "CountBadge", conformance: "canonical", sources: [{ path: "components/ui/CountBadge.tsx" }], render: () => <><CountBadge count={4} /><CountBadge count={12} /></> },
      { id: "count-pill", label: "CountPill", conformance: "reimplementation", sources: [{ path: "components/ui/CountPill.tsx" }], render: () => <><CountPill tone="muted">7</CountPill><CountPill tone="danger">3</CountPill></> },
      { id: "gradient", label: "coral-gradient badge (legacy)", conformance: "reimplementation", sources: [{ path: "legacy filter menu" }], render: () => <span style={{ fontSize: 11, fontWeight: 700, color: "#fff", background: `linear-gradient(135deg,${CORAL},#E55B3D)`, borderRadius: 999, padding: "2px 8px" }}>5</span> },
    ],
    render: () => <Stage width={300}><div style={{ display: "flex", gap: 12, alignItems: "center" }}><CountBadge count={4} /><CountPill tone="muted">7</CountPill></div></Stage>,
  },
  {
    id: "cmp-badges",
    name: "Badges & statuses — Pill vs StatusPill vs StatusDot vs bespoke",
    category: "cmp-badges",
    status: "not-reviewed",
    conformance: "mixed",
    summary: "COMPARISON. The status/badge family: Pill (the canonical tonal pill — brand/success/warning/danger/info/muted, optional glass), StatusPill (the reminders status pill), StatusDot (a bare state dot), and bespoke status chips (the LinkCard BADGE_STYLE withdrawal/cascade chips, chain-map status colours, MetaStatRow). Differences: Pill is tonal + glass-optional; StatusPill/StatusDot are reminders-specific; the bespoke chips bake their own colours. No winner chosen.",
    keywords: ["badge", "status", "pill", "dot", "tone", "chip", "comparison"],
    sources: [
      { path: "components/ui/Pill.tsx", note: "canonical tonal pill" },
      { path: "components/reminders/StatusPill.tsx", note: "reminders status pill" },
      { path: "components/ui/StatusDot.tsx", note: "state dot" },
    ],
    variants: [
      { id: "pill", label: "Pill (tones)", conformance: "canonical", sources: [{ path: "components/ui/Pill.tsx" }], render: () => <><Pill tone="success" size="sm" glass>Active</Pill><Pill tone="warning" size="sm" glass>Invited</Pill><Pill tone="danger" size="sm" glass>Bounced</Pill><Pill tone="muted" size="sm">Unclaimed</Pill></> },
      { id: "status-dot", label: "StatusDot", conformance: "canonical", sources: [{ path: "components/ui/StatusDot.tsx" }], render: () => <><StatusDot tone="success" label="On track" /><StatusDot tone="warning" label="Watch" /><StatusDot tone="danger" label="At risk" /></> },
      { id: "bespoke", label: "bespoke status chips (LinkCard BADGE_STYLE)", conformance: "reimplementation", sources: [{ path: "components/chain/LinkCard.tsx" }], render: () => <><span style={{ fontSize: 10, fontWeight: 600, color: "#7c3aed", background: "rgba(124,58,237,0.08)", border: "0.5px solid rgba(124,58,237,0.2)", borderRadius: 4, padding: "2px 6px" }}>Going back to market</span><span style={{ fontSize: 10, fontWeight: 600, color: "#b45309", background: "rgba(180,83,9,0.08)", border: "0.5px solid rgba(180,83,9,0.2)", borderRadius: 4, padding: "2px 6px" }}>Break chain</span></> },
    ],
    render: () => <Stage width={360}><div style={{ display: "flex", gap: 8, alignItems: "center" }}><Pill tone="success" size="sm" glass>Active</Pill><Pill tone="warning" size="sm" glass>Invited</Pill><StatusDot tone="danger" label="At risk" /></div></Stage>,
  },
  {
    id: "cmp-inputs",
    name: "Inputs & form controls — LabelInput/Select/toggles vs alternates",
    category: "cmp-inputs",
    status: "not-reviewed",
    conformance: "mixed",
    summary: "COMPARISON. Competing form controls: LabelInput (floating-label field) vs the raw .agent-field input; Select (canonical) vs raw <select>; PriceField vs PriceInput (two £ inputs — conformance unknown, a real competing pair); SegmentedSwitch vs the arc segmented-control (unknown); LiquidToggle (canonical toggle) vs the arc Switch (reconciled). Differences documented per-pair. No winner chosen — the £-input and segmented pairs are exactly the decisions this audit was commissioned for.",
    keywords: ["input", "field", "select", "toggle", "price", "segmented", "form control", "comparison"],
    sources: [
      { path: "components/ui/LabelInput.tsx", note: "floating-label field" },
      { path: "components/ui/PriceField.tsx", note: "£ input A (unknown)" },
      { path: "components/ui/PriceInput.tsx", note: "£ input B (unknown)" },
      { path: "components/ui/SegmentedSwitch.tsx", note: "vs arc segmented-control (unknown)" },
    ],
    variants: [
      { id: "labelinput", label: "LabelInput vs raw field", conformance: "canonical", sources: [{ path: "components/ui/LabelInput.tsx" }], render: () => <div style={{ display: "grid", gap: 10, width: 260 }}><LabelInput label="LabelInput" value="Floating label" onChange={() => {}} /><input className="agent-field" placeholder="raw .agent-field" style={{ padding: "9px 11px", fontSize: 13, borderRadius: 10, border: "1px solid rgba(23,23,30,0.16)" }} /></div> },
      { id: "price", label: "PriceField vs PriceInput", conformance: "unknown", sources: [{ path: "components/ui/PriceField.tsx" }, { path: "components/ui/PriceInput.tsx" }], render: () => <div style={{ display: "grid", gap: 10, width: 220 }}><PriceField value={485000} onChange={() => {}} /><PriceInput value={485000} onChange={() => {}} /></div> },
      { id: "segmented", label: "SegmentedSwitch", conformance: "unknown", sources: [{ path: "components/ui/SegmentedSwitch.tsx" }], render: () => <SegmentedSwitch ariaLabel="Scope" options={[{ id: "a", label: "Company" }, { id: "b", label: "Personal" }]} value="a" onChange={() => {}} /> },
      { id: "toggle", label: "LiquidToggle", conformance: "canonical", sources: [{ path: "components/ui/LiquidToggle.tsx" }], render: () => <LiquidToggle checked onChange={() => {}} /> },
    ],
    exceptions: [{ title: "Two cases where you need to pick the winner", detail: "We have two price fields and two segmented switches that do much the same job. We've left these marked as undecided because choosing which one becomes the standard is your call.", scope: "shared" }],
    render: () => <Stage width={300}><div style={{ display: "grid", gap: 10 }}><LabelInput label="LabelInput" value="Floating label" onChange={() => {}} /><PriceField value={485000} onChange={() => {}} /></div></Stage>,
  },
  {
    id: "cmp-type",
    name: "Typography — the scale vs auth type vs eyebrows",
    category: "cmp-type",
    status: "not-reviewed",
    conformance: "mixed",
    summary: "COMPARISON. The type treatments: the canonical type scale (Display 32 → Eyebrow 10, Geist, weights 400/500/600, warm ink #2D1810) vs the auth heading exception (28/600/warm after the 2026-11-19 alignment, previously 30/800/cool #20242E) vs the UPPERCASE eyebrow treatment (being retired to sentence-case in the sign-off audits). Differences: weight, colour-temperature and casing. No winner chosen (the scale is the documented canonical; auth is a captured exception).",
    keywords: ["typography", "type scale", "heading", "eyebrow", "uppercase", "sentence case", "comparison"],
    sources: [
      { path: "design/tokens.ts", note: "canonical type scale" },
      { path: "app/login/page.tsx", note: "auth heading exception" },
    ],
    variants: [
      { id: "scale", label: "Type scale (canonical)", conformance: "canonical", sources: [{ path: "design/tokens.ts" }], render: () => <div style={{ display: "grid", gap: 6 }}><span style={{ fontSize: 28, fontWeight: 600, color: "#2D1810", letterSpacing: "-0.01em" }}>H1 28 / 600</span><span style={{ fontSize: 17, fontWeight: 600, color: "#2D1810" }}>H3 17 / 600</span><span style={{ fontSize: 14, color: "#2D1810" }}>Body 14 / 400</span></div> },
      { id: "auth", label: "Auth heading (exception)", conformance: "reimplementation", sources: [{ path: "app/login/page.tsx" }], render: () => <span style={{ fontSize: 28, fontWeight: 600, color: "#2D1810", letterSpacing: "-0.01em" }}>Welcome back</span> },
      { id: "eyebrow", label: "UPPERCASE eyebrow (being retired)", conformance: "reimplementation", sources: [{ path: "various" }], render: () => <span style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "#9a948c" }}>Section eyebrow</span> },
    ],
    render: () => <Stage width={340}><div style={{ display: "grid", gap: 6 }}><span style={{ fontSize: 28, fontWeight: 600, color: "#2D1810" }}>H1 28 / 600</span><span style={{ fontSize: 14, color: "#2D1810" }}>Body 14 / 400</span></div></Stage>,
  },
  {
    id: "cmp-tabs",
    name: "Tabs & navigation — GlassTabs vs SearchTabsBar vs bespoke strips vs rail",
    category: "cmp-tabs",
    status: "not-reviewed",
    conformance: "mixed",
    summary: "COMPARISON. The tab/nav family: GlassTabs (the canonical tab strip, used by automated-emails + others), SearchTabsBar (the extracted search+status-tabs container), AgentNavRail (the sliding-coral-spotlight sidebar rail behind both settings navs), and bespoke pill/tab strips still hand-rolled on some pages (chains, chase). Differences: GlassTabs is a glass segmented strip; the rail is a vertical spotlight; bespoke strips are ad-hoc pills. No winner chosen.",
    keywords: ["tabs", "navigation", "glasstabs", "nav rail", "segmented", "spotlight", "comparison"],
    sources: [
      { path: "components/ui/GlassTabs.tsx", note: "canonical tab strip" },
      { path: "components/layout/AgentNavRail.tsx", note: "sidebar rail" },
    ],
    variants: [
      { id: "glasstabs", label: "GlassTabs", conformance: "canonical", sources: [{ path: "components/ui/GlassTabs.tsx" }], render: () => <GlassTabs ariaLabel="demo" tabs={[{ value: "a", label: "By sale" }, { value: "b", label: "Outbox" }, { value: "c", label: "History" }]} current="a" onSelect={() => {}} /> },
      { id: "bespoke", label: "bespoke pill strip", conformance: "reimplementation", sources: [{ path: "various pages" }], render: () => <div style={{ display: "flex", gap: 6 }}>{["Chains", "Needs chain", "Check-ins"].map((t, i) => <span key={t} style={{ fontSize: 11.5, fontWeight: 600, padding: "5px 10px", borderRadius: 999, background: i === 0 ? CORAL : "rgba(23,23,30,0.06)", color: i === 0 ? "#fff" : "#9a948c" }}>{t}</span>)}</div> },
    ],
    render: () => <Stage wide width={420}><GlassTabs ariaLabel="demo" tabs={[{ value: "a", label: "By sale" }, { value: "b", label: "Outbox" }, { value: "c", label: "History" }]} current="a" onSelect={() => {}} /></Stage>,
  },
  {
    id: "cmp-modals",
    name: "Modals & dialogs — ui/Modal vs bespoke createPortal modals",
    category: "cmp-modals",
    status: "not-reviewed",
    conformance: "mixed",
    summary: "COMPARISON. Canonical: ui/Modal (the shared modal primitive — backdrop, Escape, scroll-lock, agent-modal-in motion). Competitors: the many bespoke createPortal modals (AgentDocumentUpload, delete-account confirm, EmailTemplatesManager ConfirmDialog, the new-sale guard modals, BusinessTeamView seat-confirm…) that each hand-roll portal + backdrop. Launch both to compare. Differences: the primitive centralises a11y + motion; the bespoke ones vary. No winner chosen.",
    keywords: ["modal", "dialog", "portal", "confirm", "backdrop", "comparison"],
    sources: [
      { path: "components/ui/Modal.tsx", note: "canonical primitive" },
      { path: "various", note: "bespoke createPortal modals" },
    ],
    variants: [
      { id: "ui-modal", label: "ui/Modal (canonical)", conformance: "canonical", sources: [{ path: "components/ui/Modal.tsx" }], render: () => <LaunchModal label="Open ui/Modal" title="Canonical modal">{mbody ? <div style={mbody}>Backdrop, Escape, scroll-lock, agent-modal-in.</div> : null}</LaunchModal> },
      { id: "bespoke-modal", label: "bespoke createPortal confirm", conformance: "reimplementation", sources: [{ path: "components/account/v2/AccountDangerZonePlain.tsx" }], render: () => <Stage width={300}><div style={{ fontSize: 12.5, color: "#9a948c", textAlign: "center" }}>Bespoke confirm modals (type-to-confirm delete, seat-confirm, template delete) hand-roll portal + backdrop — launchable in their own entries (s2-danger-zone, s2-business-team).</div></Stage> },
    ],
    render: () => <Stage width={300}><LaunchModal label="Open ui/Modal" title="Canonical modal"><div style={mbody}>Canonical modal.</div></LaunchModal></Stage>,
  },
  {
    id: "cmp-drawers",
    name: "Drawers & sheets — ui/Drawer vs AccountDrawer vs ChainDrawer vs bottom-sheet",
    category: "cmp-drawers",
    status: "not-reviewed",
    conformance: "mixed",
    summary: "COMPARISON. The slide-in family: ui/Drawer (the shared right-drawer primitive), AccountDrawer (the settings section drawer with a coral SheetBandHeader), ChainDrawer (the per-chain edit/invite drawer), and PartnerPopup (a card-on-desktop / animated-bottom-sheet-on-mobile shell). Launch ui/Drawer + AccountDrawer to compare. Differences: header treatment, mobile behaviour (right-slide vs bottom-sheet), and width. No winner chosen.",
    keywords: ["drawer", "sheet", "slide-in", "bottom sheet", "panel", "comparison"],
    sources: [
      { path: "components/ui/Drawer.tsx", note: "canonical primitive" },
      { path: "components/account/chrome/AccountDrawer.tsx", note: "settings drawer" },
      { path: "components/agent/partners/PartnerPopup.tsx", note: "card / bottom-sheet" },
    ],
    variants: [
      { id: "ui-drawer", label: "ui/Drawer (canonical)", conformance: "canonical", sources: [{ path: "components/ui/Drawer.tsx" }], render: () => <LaunchDrawer label="Open ui/Drawer" title="Canonical drawer"><div style={mbody}>Right slide-in, agent-drawer-in.</div></LaunchDrawer> },
      { id: "account-drawer", label: "AccountDrawer (coral band)", conformance: "reimplementation", sources: [{ path: "components/account/chrome/AccountDrawer.tsx" }], render: () => <LaunchAccountDrawer /> },
    ],
    render: () => <Stage width={320}><LaunchDrawer label="Open ui/Drawer" title="Canonical drawer"><div style={mbody}>Canonical drawer.</div></LaunchDrawer></Stage>,
  },
  {
    id: "cmp-popovers",
    name: "Popovers & dropdowns — ui/Popover vs bespoke menus",
    category: "cmp-popovers",
    status: "not-reviewed",
    conformance: "mixed",
    summary: "COMPARISON. Canonical: ui/Popover + AnchoredPanel + the Popover 'menu' preset (agent-dropdown 140ms). Built on it: RowActionsMenu, the LinkCard CardMenu, SnoozeMenu, SectionMasterControl — all use Popover. Competitors: the few still-bespoke anchored menus + the RiskBadgeWithPopover hand-rolled popover (registered, full rewrite deferred). Differences: shared Popover centralises anchoring + outside-click + motion. No winner chosen.",
    keywords: ["popover", "dropdown", "menu", "anchored", "overflow", "comparison"],
    sources: [
      { path: "components/ui/Popover.tsx", note: "canonical (Popover + AnchoredPanel + Tooltip)" },
      { path: "components/transactions/RiskBadgeWithPopover.tsx", note: "hand-rolled popover (registered)" },
    ],
    variants: [
      { id: "ui-popover", label: "ui/Popover menu", conformance: "canonical", sources: [{ path: "components/ui/Popover.tsx" }], render: () => <div style={{ display: "flex", justifyContent: "center" }}><RowActionsMenu items={[{ label: "Edit", onClick: () => {} }, { label: "Remove", onClick: () => {}, danger: true }]} /></div> },
      { id: "tooltip", label: "ui/Popover Tooltip", conformance: "canonical", sources: [{ path: "components/ui/Popover.tsx" }], render: () => <Tooltip content="Canonical tooltip"><span style={{ fontSize: 12.5, color: CORAL, cursor: "default" }}>Hover me</span></Tooltip> },
    ],
    render: () => <Stage width={240}><div style={{ display: "flex", justifyContent: "center" }}><RowActionsMenu items={[{ label: "Edit", onClick: () => {} }, { label: "Remove", onClick: () => {}, danger: true }]} /></div></Stage>,
  },
  {
    id: "cmp-journeys",
    name: "Journey & progress — 5 renderers + bars + rings + dots + timeline",
    category: "cmp-journeys",
    status: "not-reviewed",
    conformance: "mixed",
    summary: "COMPARISON — the biggest overlap. The progress/journey renderers: the 5 journey implementations (MilestoneTimelineStrip, StageBar, ChainStepTicks, ExchangeCelebration, ChainMiniMap/ChainNodeStepper), plus JourneyBar (the files-row stage bar), NumberedTimeline, ProgressBar, ProgressRing, StepDots, StageBar (the unified 'N of 6'). Differences: horizontal strip vs bar vs ticks vs ring vs numbered ladder — all expressing 'how far along'. No winner chosen (these are the clearest consolidation candidates).",
    keywords: ["journey", "progress", "timeline", "stepper", "bar", "ring", "dots", "milestone", "comparison"],
    sources: [
      { path: "components/ui/NumberedTimeline.tsx", note: "numbered timeline" },
      { path: "components/ui/ProgressRing.tsx", note: "ring" },
      { path: "components/ui/ProgressBar.tsx", note: "bar" },
      { path: "components/ui/StepDots.tsx", note: "dots" },
    ],
    variants: [
      { id: "ring-bar-dots", label: "ProgressRing / ProgressBar / StepDots", conformance: "canonical", sources: [{ path: "components/ui/ProgressRing.tsx" }], render: () => <><ProgressRing value={62} /><div style={{ width: 120 }}><ProgressBar percent={62} /></div><StepDots done={3} total={6} /></> },
      { id: "numbered", label: "NumberedTimeline", conformance: "canonical", sources: [{ path: "components/ui/NumberedTimeline.tsx" }], render: () => <NumberedTimeline items={["Instruct your solicitor", "Searches ordered", "Enquiries raised", "Exchange"]} /> },
      { id: "stage-bar", label: "StageBar ('N of 6')", conformance: "canonical", sources: [{ path: "components/ui/StageBar.tsx" }], render: () => <div style={{ width: 200 }}><div style={{ display: "flex", gap: 3 }}>{Array.from({ length: 6 }).map((_, i) => <span key={i} style={{ flex: 1, height: 6, borderRadius: 3, background: i < 3 ? CORAL : "rgba(23,23,30,0.1)" }} />)}</div></div> },
    ],
    render: () => <Stage width={360}><div style={{ display: "flex", gap: 16, alignItems: "center" }}><ProgressRing value={62} /><div style={{ width: 120 }}><ProgressBar percent={62} /></div><StepDots done={3} total={6} /></div></Stage>,
  },
  {
    id: "cmp-motion",
    name: "Motion & animation — replay the real durations + easings",
    category: "cmp-motion",
    status: "not-reviewed",
    conformance: "mixed",
    summary: "COMPARISON (interactive). Replay the app's real motion configs side by side: Popover agent-dropdown 140ms cubic-bezier(0,0,0.2,1); Modal/Drawer-in 240ms cubic-bezier(0.25,0,0,1); Bloom tab-load 520ms cubic-bezier(0.25,0,0,1) (per-block delay min(i,14)*50ms); recon-chip spring cubic-bezier(0.34,1.56,0.64,1) 180ms; ExchangeCelebration pop 240ms cubic-bezier(0.16,1,0.3,1) (confetti 3000ms). Press Replay to compare pacing + overshoot. No winner chosen — this surfaces the durations for a consistency decision.",
    keywords: ["motion", "animation", "transition", "duration", "spring", "easing", "bloom", "replay", "comparison"],
    sources: [
      { path: "components/hub/BloomStage (data-bloom)", note: "520ms bloom" },
      { path: "components/ui/Modal.tsx / Drawer.tsx", note: "240ms in" },
      { path: "components/ui/Popover.tsx", note: "140ms dropdown" },
    ],
    render: () => <Stage wide width={560}><MotionComparator /></Stage>,
  },
  {
    id: "cmp-density",
    name: "Spacing & density — control sizes + card paddings",
    category: "cmp-density",
    status: "not-reviewed",
    conformance: "mixed",
    summary: "COMPARISON. The density variations: control heights (LabelInput md 48 vs sm 40; Button lg vs sm), card paddings (12 / 14 / 16 / 22), and row paddings (settings rows 11–12px vs list rows 10px). Differences documented as value pairs. No winner chosen — this surfaces the density spread for a scale decision; the sizing foundation entries hold the canonical values.",
    keywords: ["spacing", "density", "padding", "size", "height", "comparison"],
    sources: [{ path: "design/tokens.ts", note: "spacing + sizing tokens" }],
    render: () => (
      <Stage wide width={520}>
        <div style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}><LabelInput label="md (48)" value="Comfortable" onChange={() => {}} /><LabelInput label="sm (40)" size="sm" value="Dense" onChange={() => {}} /></div>
          <div style={{ display: "flex", gap: 10 }}>{[12, 16, 22].map((p) => <div key={p} style={{ padding: p, border: "1px solid rgba(23,23,30,0.1)", borderRadius: 12, fontSize: 11.5, color: "#6b6560" }}>pad {p}</div>)}</div>
        </div>
      </Stage>
    ),
  },
  {
    id: "cmp-borders",
    name: "Borders, radii & shadows — the radius + elevation spread",
    category: "cmp-borders",
    status: "not-reviewed",
    conformance: "mixed",
    summary: "COMPARISON. The radius spread actually in use (10 / 12 / 13 / 14 / 16 / 18 across cards, chips and sheets) and the elevation spread (hairline border-only vs soft shadow vs layered glass shadow). Differences shown as swatches. No winner chosen — surfaces the radius/elevation inconsistency for a token decision; the radii/elevation foundation entries hold the canonical values.",
    keywords: ["border", "radius", "corner", "shadow", "elevation", "comparison"],
    sources: [{ path: "design/tokens.ts", note: "radii + elevation tokens" }],
    render: () => (
      <Stage wide width={520}>
        <div style={{ display: "grid", gap: 14 }}>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>{[10, 12, 13, 14, 16, 18].map((r) => <div key={r} style={{ width: 60, height: 44, borderRadius: r, border: "1px solid rgba(23,23,30,0.14)", display: "grid", placeItems: "center", fontSize: 10.5, color: "#6b6560" }}>{r}px</div>)}</div>
          <div style={{ display: "flex", gap: 14 }}>{[["hairline", "0 0 0 1px rgba(23,23,30,0.08)"], ["soft", "0 1px 3px rgba(30,20,15,0.08)"], ["layered", "0 8px 28px rgba(30,20,15,0.18)"]].map(([k, s]) => <div key={k} style={{ width: 90, height: 48, borderRadius: 12, background: "#fff", boxShadow: s as string, display: "grid", placeItems: "center", fontSize: 10.5, color: "#6b6560" }}>{k}</div>)}</div>
        </div>
      </Stage>
    ),
  },
  {
    id: "cmp-responsive",
    name: "Responsive behaviour — the adaptation patterns",
    category: "cmp-responsive",
    status: "not-reviewed",
    conformance: "mixed",
    summary: "COMPARISON. The responsive adaptation patterns in use: the settings sidebar (sticky 260px desktop → off-canvas drawer + hamburger < breakpoint), FilesWorkspace view pills (→ a ViewSelect popover < 900px), PartnerPopup (centred card → bottom sheet on mobile), and container-query headers (AgencyNameField). Differences documented. No winner chosen — the breakpoints/themes foundation entries are still to be decided. Each catalogued preview can also be inspected at desktop 1280 / mobile 375 via the workspace.",
    keywords: ["responsive", "breakpoint", "mobile", "off-canvas", "container query", "adaptation", "comparison"],
    sources: [
      { path: "components/account/chrome/AccountShell.tsx", note: "sticky sidebar → off-canvas" },
      { path: "components/transactions/FilesWorkspace.tsx", note: "view pills → ViewSelect popover" },
    ],
    render: () => (
      <Stage wide width={520}>
        <div style={{ display: "flex", gap: 14 }}>
          <div style={{ flex: 1, border: "1px solid rgba(23,23,30,0.1)", borderRadius: 12, padding: 12 }}><div style={{ fontSize: 11, fontWeight: 700, color: "#6b6560", marginBottom: 6 }}>Desktop ≥ bp</div><div style={{ display: "flex", gap: 6 }}><div style={{ width: 40, height: 60, borderRadius: 8, background: "rgba(23,23,30,0.06)" }} /><div style={{ flex: 1, height: 60, borderRadius: 8, background: "rgba(23,23,30,0.03)" }} /></div></div>
          <div style={{ flex: 1, border: "1px solid rgba(23,23,30,0.1)", borderRadius: 12, padding: 12 }}><div style={{ fontSize: 11, fontWeight: 700, color: "#6b6560", marginBottom: 6 }}>Mobile &lt; bp</div><div style={{ display: "grid", gap: 6 }}><div style={{ height: 14, borderRadius: 6, background: "rgba(23,23,30,0.08)" }} /><div style={{ height: 40, borderRadius: 8, background: "rgba(23,23,30,0.03)" }} /></div></div>
        </div>
      </Stage>
    ),
  },
];

// ── Phase 6 — patterns + lifecycle (real, in-app; empties documented in manifest §11) ──

const P6_ENTRIES: ComponentEntry[] = [
  {
    id: "p6-destructive",
    name: "Confirmation & destructive actions (pattern)",
    category: "destructive",
    status: "not-reviewed",
    conformance: "mixed",
    summary: "PATTERN. How the app confirms destructive/irreversible actions — three real treatments: (a) type-to-confirm modal (delete account — type your email), (b) inline danger-confirm (cancel plan, sign-out-everywhere, remove teammate: a quiet trigger → in-place \"Yes, remove\"/\"Keep\"), (c) confirm-dialog (template delete). All use \"remove\" not \"delete\" in copy (Law 21). References s2-danger-zone, s2-biz-payment-method (CancelPlanButton), s2-business-team, s2-templates-manager. Representation of the three treatments.",
    keywords: ["destructive", "confirm", "delete", "remove", "danger", "type to confirm", "pattern"],
    sources: [
      { path: "components/account/v2/AccountDangerZonePlain.tsx", note: "type-to-confirm modal" },
      { path: "components/progression/CancelPlanButton.tsx", note: "inline danger-confirm" },
      { path: "components/account/templates/EmailTemplatesManager.tsx", note: "confirm-dialog" },
    ],
    render: () => (
      <Stage wide width={520}>
        <div style={{ display: "grid", gap: 10 }}>
          <div style={{ padding: 12, border: "1px solid var(--agent-danger-border,rgba(199,62,62,0.3))", borderRadius: 12 }}><div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--agent-danger,#C73E3E)" }}>Type-to-confirm</div><div style={{ fontSize: 12, color: "#9a948c", marginTop: 4 }}>Type your email to remove your account</div></div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: 12, border: "1px solid rgba(23,23,30,0.1)", borderRadius: 12 }}><span style={{ fontSize: 12.5, color: "#2d1810" }}>Cancel plan?</span><Button variant="secondary" size="sm">Yes, cancel</Button><span style={{ fontSize: 12, color: "#9a948c" }}>Keep</span></div>
        </div>
      </Stage>
    ),
  },
  {
    id: "p6-feedback",
    name: "Saving / loading / success feedback (pattern)",
    category: "feedback",
    status: "not-reviewed",
    conformance: "mixed",
    summary: "PATTERN. How the app signals progress + outcome: explicit-Save dirty-state (button enables on change → \"Saving…\" → \"Saved\" flash), autosave with a transient \"Saved\" + optimistic-revert-on-error (toggles), the AgentToaster (success/error toasts), skeleton loaders, and the submit overlay. References the settings forms (s2-*), AgentToaster, BloomStage. Representation of the save-state progression.",
    keywords: ["feedback", "saving", "loading", "success", "toast", "optimistic", "skeleton", "pattern"],
    sources: [
      { path: "components/agent/AgentToaster.tsx", note: "toasts" },
      { path: "components/account/client-portal/BusinessInviteMode.tsx", note: "autosave + Saved flash + revert" },
    ],
    render: () => (
      <Stage wide width={460}>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <Button variant="primary" size="sm" style={coralBtn}>Save</Button>
          <Button variant="primary" size="sm" style={coralBtn} loading>Saving…</Button>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "#2F9E63", fontSize: 12.5, fontWeight: 600 }}><CheckCircleI size={16} weight="fill" /> Saved</span>
          <span style={{ width: 120, height: 10, borderRadius: 5, background: "rgba(23,23,30,0.08)" }} />
        </div>
      </Stage>
    ),
  },
  {
    id: "p6-conventions",
    name: "Navigation & interaction conventions (pattern)",
    category: "conventions",
    status: "not-reviewed",
    conformance: "mixed",
    summary: "PATTERN. The recurring interaction conventions: animated back-links (SettingsBackLink, AccountPageHeader), URL-driven tabs (automated-emails, all-files status tabs sync to the query string), the BloomStage entrance (opacity+translateY+blur, per-block delay), optimistic-update-then-revert, and the \"take me straight to it\" focus deep-links (?focus=onward). Representation + references.",
    keywords: ["conventions", "navigation", "back link", "url tabs", "bloom", "optimistic", "deep link", "pattern"],
    sources: [
      { path: "components/agent/SettingsBackLink.tsx", note: "animated back-link" },
      { path: "app/agent/automated-emails/AutomatedEmailsListView.tsx", note: "URL-driven tabs" },
    ],
    render: () => (
      <Stage wide width={460}>
        <div style={{ display: "grid", gap: 10 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, color: CORAL, fontWeight: 600 }}><ArrowLeft size={14} /> Back to Sales Progressor</span>
          <div style={{ display: "flex", gap: 6 }}>{["All", "Active", "On hold"].map((t, i) => <span key={t} style={{ fontSize: 11.5, fontWeight: 600, padding: "4px 10px", borderRadius: 999, background: i === 1 ? "rgba(255,107,74,0.1)" : "transparent", color: i === 1 ? CORAL : "#9a948c" }}>{t}</span>)}<span style={{ fontSize: 11, color: "#bdb6ad", alignSelf: "center" }}>?tab= sync</span></div>
        </div>
      </Stage>
    ),
  },
  {
    id: "p6-restricted",
    name: "Restricted-permission surfaces (lifecycle)",
    category: "restricted",
    status: "not-reviewed",
    conformance: "mixed",
    summary: "LIFECYCLE. How the app gates surfaces: founder-gated (isFounderEmail → notFound: progressor-network, completions workspace), flag-gated (progressionBusinessesEnabled, MOVE_INVITES_ENABLED → notFound), role-gated (internal-only Focus → 404 for agency; director-only settings tabs), and allowlist-gated (migrate → canMigrateSale). The common treatment is `notFound()` / redirect, not a visible \"no access\" screen. Representation + references; a finding, not a component.",
    keywords: ["restricted", "permission", "gated", "founder", "flag", "role", "not found", "lifecycle"],
    sources: [
      { path: "lib/security/founder.ts", note: "isFounderEmail gate" },
      { path: "app/agent/focus/page.tsx", note: "internal-only → 404" },
    ],
    render: () => (
      <Stage width={380}><div style={{ display: "grid", gap: 8, placeItems: "center", textAlign: "center", padding: 16 }}><Lock size={26} weight="regular" color="#9a948c" /><span style={{ fontSize: 13.5, fontWeight: 650, color: "#2d1810" }}>Gated surfaces resolve to notFound / redirect</span><span style={{ fontSize: 12, color: "#9a948c" }}>founder · flag · role · allowlist — no visible “no access” screen</span></div></Stage>
    ),
  },
  {
    id: "p6-exceptional",
    name: "Errors & exceptional conditions (lifecycle)",
    category: "exceptional",
    status: "not-reviewed",
    conformance: "mixed",
    summary: "LIFECYCLE. The real exceptional states: failed/blocked payment (PaymentBlockBanner — warning then account-blocked), email bounce flags (chain/chase), token expired/invalid (invite + reset), inline validation errors (InlineAlert — invalid email, password mismatch), and the \"couldn't save, try again\" error state. References p3-billing-payment-block, s2-inline-alert, p4-invite-acceptance. Representation of the error treatments.",
    keywords: ["error", "exceptional", "failed payment", "bounce", "expired", "validation", "lifecycle"],
    sources: [
      { path: "components/billing/PaymentBlockBanner.tsx", note: "failed/blocked payment" },
      { path: "components/ui/InlineAlert.tsx", note: "inline validation errors" },
    ],
    render: () => (
      <Stage wide width={460}>
        <div style={{ display: "grid", gap: 10 }}>
          <InlineAlert kind="danger">Enter a valid email address.</InlineAlert>
          <InlineAlert kind="warning">This invite link has expired.</InlineAlert>
        </div>
      </Stage>
    ),
  },
  {
    id: "p6-account-lifecycle",
    name: "Account population states — empty → partial → full → high-volume (lifecycle)",
    category: "full-accounts",
    status: "not-reviewed",
    conformance: "mixed",
    summary: "LIFECYCLE. The same surfaces render across account-population states: EMPTY (onboarding heroes — AllFilesEmptyState, ClientsEmptyState, hub FirstSaleHero), PARTIAL (a few files — roster/pipeline with 1–3 rows), FULL (the populated workspaces), HIGH-VOLUME (pipeline/table with many rows + the Map view + forecast). These are states of the P3 surfaces, not new components — referenced here so the lifecycle progression is findable. Representation of the progression.",
    keywords: ["lifecycle", "empty", "partial", "full", "high volume", "population", "states"],
    sources: [
      { path: "components/transactions/AllFilesEmptyState.tsx", note: "empty" },
      { path: "components/transactions/FilesWorkspace.tsx", note: "partial / full / high-volume" },
    ],
    render: () => (
      <Stage wide width={520}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 8 }}>
          {[["Empty", "hero"], ["Partial", "1–3 rows"], ["Full", "workspace"], ["High-vol", "+map/forecast"]].map(([k, v]) => <div key={k} style={{ border: "1px solid rgba(23,23,30,0.1)", borderRadius: 10, padding: "10px 8px", textAlign: "center" }}><div style={{ fontSize: 12, fontWeight: 650, color: "#2d1810" }}>{k}</div><div style={{ fontSize: 10.5, color: "#9a948c" }}>{v}</div></div>)}
        </div>
      </Stage>
    ),
  },
  {
    id: "p6-first-login",
    name: "First login / first-run states (lifecycle)",
    category: "first-login",
    status: "not-reviewed",
    conformance: "mixed",
    summary: "LIFECYCLE. The first-run experiences: the welcome modal (signed-off), the hub FirstSaleHero, the claim first-run arc (p4-claim-flow), the invite-acceptance → set-password → land flow (p4-invite-acceptance), and the DemoHeroCard \"see how it works\" (builds a 3-file demo). References existing entries; representation of the first-run entry points.",
    keywords: ["first login", "first run", "welcome", "onboarding", "demo", "lifecycle"],
    sources: [
      { path: "components/transactions-v2/DemoHeroCard.tsx", note: "see-how-it-works demo" },
      { path: "app/agent/hub/hub-view.tsx", note: "FirstSaleHero" },
    ],
    render: () => <Stage width={400}><div style={{ display: "grid", gap: 10, placeItems: "center", textAlign: "center", padding: 16 }}><House size={28} weight="regular" color={CORAL} /><span style={{ fontSize: 15, fontWeight: 700, color: "#2d1810" }}>Welcome — let&apos;s add your first sale</span><div style={{ display: "flex", gap: 8 }}><Button variant="primary" size="sm" style={coralBtn}>Add a sale</Button><Button variant="secondary" size="sm">See how it works</Button></div></div></Stage>,
  },
];

// ── IA — interaction-audit approved patterns (demos reuse the real motion-kit) ──

function IaMorphToggle({ a, b }: { a: ReactNode; b: ReactNode }) {
  const [on, setOn] = useState(false);
  return <button type="button" onClick={() => setOn((v) => !v)} style={{ border: "1px solid rgba(23,23,30,0.14)", background: "#fff", borderRadius: 9, padding: "8px 12px", cursor: "pointer", color: "#6b6560" }}><IaMorphIcon active={on} a={a} b={b} /></button>;
}
function IaCopyDemo() {
  const [copied, setCopied] = useState(false);
  return <button type="button" onClick={() => { setCopied(true); setTimeout(() => setCopied(false), 1400); }} style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 12.5, fontWeight: 600, color: copied ? "var(--agent-success,#1F8A4A)" : CORAL, border: `1px solid ${copied ? "var(--agent-success,#1F8A4A)" : CORAL}`, background: "#fff", borderRadius: 9, padding: "7px 13px", cursor: "pointer", transition: `color ${IA_MOTION.base}ms, border-color ${IA_MOTION.base}ms` }}><IaMorphIcon active={copied} a={<CopyI2 size={15} />} b={<CheckI2 size={15} weight="bold" />} size={15} /> {copied ? "Copied" : "Copy link"}</button>;
}
function IaCollapseDemo() {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ width: 280, border: "1px solid rgba(23,23,30,0.1)", borderRadius: 12, padding: 12, background: "#fff" }}>
      <button type="button" onClick={() => setOpen((v) => !v)} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", border: "none", background: "transparent", cursor: "pointer", padding: 0 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: "#2d1810" }}>Chain details</span>
        <span style={{ display: "inline-flex", transition: `transform ${IA_MOTION.base}ms`, transform: open ? "rotate(180deg)" : "none" }}><CaretDown size={14} /></span>
      </button>
      <IaCollapse open={open}><div style={{ padding: "10px 0 2px", fontSize: 12.5, color: "#6b6560", lineHeight: 1.5 }}>Grows in place — no jump, content stays mounted.</div></IaCollapse>
    </div>
  );
}
function IaListDemo() {
  const [rows, setRows] = useState(["1 Sample Street", "22 Fictional Road", "14 Example Avenue"]);
  const [exiting, setExiting] = useState<string | null>(null);
  const reduced = useIaReducedMotion();
  const remove = (r: string) => { if (reduced) { setRows((rs) => rs.filter((x) => x !== r)); return; } setExiting(r); setTimeout(() => { setRows((rs) => rs.filter((x) => x !== r)); setExiting(null); }, IA_MOTION.base); };
  return <div style={{ width: 260, display: "grid", gap: 6 }}>{rows.map((r) => <div key={r} style={{ display: "flex", justifyContent: "space-between", padding: "9px 11px", border: "1px solid rgba(23,23,30,0.1)", borderRadius: 10, background: "#fff", transition: reduced ? "none" : `opacity ${IA_MOTION.base}ms, transform ${IA_MOTION.base}ms`, opacity: exiting === r ? 0 : 1, transform: exiting === r ? "translateX(-8px)" : "none" }}><span style={{ fontSize: 12.5, color: "#2d1810" }}>{r}</span><button type="button" aria-label={`Remove ${r}`} onClick={() => remove(r)} style={{ border: "none", background: "transparent", cursor: "pointer", color: "#9a948c" }}><Trash size={15} /></button></div>)}{rows.length === 0 && <span style={{ fontSize: 12, color: "#9a948c" }}>All removed.</span>}</div>;
}
function IaOptimisticDemo() {
  const [on, setOn] = useState(false);
  return <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: 240, padding: "10px 12px", border: "1px solid rgba(23,23,30,0.1)", borderRadius: 10 }}><span style={{ fontSize: 12.5, color: "#2d1810" }}>Auto-invite clients</span><button type="button" role="switch" aria-checked={on} onClick={() => setOn((v) => !v)} style={{ width: 40, height: 23, borderRadius: 999, border: "none", cursor: "pointer", background: on ? CORAL : "rgba(23,23,30,0.2)", position: "relative", transition: `background ${IA_MOTION.base}ms` }}><span style={{ position: "absolute", top: 2, left: on ? 19 : 2, width: 19, height: 19, borderRadius: "50%", background: "#fff", transition: `left ${IA_MOTION.base}ms` }} /></button></div>;
}
function IaHitAreaDemo() {
  return <span style={{ position: "relative", display: "inline-flex" }}><button type="button" aria-label="More actions" onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(23,23,30,0.07)"; }} onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }} style={{ border: "none", background: "transparent", cursor: "pointer", color: "#6b6560", display: "inline-flex", alignItems: "center", justifyContent: "center", width: 40, height: 40, borderRadius: "50%", transition: "background 120ms ease" }}><DotsI2 size={18} weight="bold" /></button><span aria-hidden style={{ position: "absolute", inset: 0, border: "1px dashed rgba(255,107,74,0.4)", borderRadius: "50%", pointerEvents: "none" }} /></span>;
}
function IaSpeedTable() {
  return <div style={{ display: "grid", gap: 6, width: 300 }}>{[["instant", "0ms — very frequent"], ["fast", "120ms — frequent"], ["base", "200ms — occasional"], ["deliberate", "280ms — rare / significant"]].map(([k, v]) => <div key={k} style={{ display: "flex", gap: 10, fontSize: 12, padding: "7px 10px", border: "1px solid rgba(23,23,30,0.1)", borderRadius: 8 }}><b style={{ minWidth: 76, color: CORAL }}>{k}</b><span style={{ color: "#46433f" }}>{v}</span></div>)}</div>;
}
function IaReducedDemo() {
  const reduced = useIaReducedMotion();
  return <div style={{ display: "grid", gap: 8, placeItems: "center" }}><div style={{ width: 36, height: 36, borderRadius: 9, background: CORAL, animation: reduced ? undefined : "sp-ia-pulse 1.2s ease-in-out infinite" }} /><span style={{ fontSize: 11.5, color: "#6b6560" }}>{reduced ? "Reduced motion on → still" : "Turn on OS reduced-motion → stops"}</span><style>{"@keyframes sp-ia-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.15)}}"}</style></div>;
}

const IA_SRC = "app/dev/interaction-audit/_audit/motion-kit.tsx";
const IA_DOC = "docs/audits/INTERACTION_UX_AUDIT.md";
const IA_APPROVED = { title: "Approved in the interaction review (2026-11-27)", detail: `A small improvement to how this feels to use, approved by Ellis in the interaction review. It's logged here but not yet built into the live app. You can try the before and after at /dev/interaction-audit, and the full write-up is in ${IA_DOC}.`, scope: "shared" as const };

const IA_ENTRIES: ComponentEntry[] = [
  {
    id: "ia-success-button", name: "Save → inline success (SuccessButton)", category: "buttons", status: "not-reviewed", conformance: "canonical",
    summary: "APPROVED interaction pattern. The button you press confirms on itself: \"Saving…\" → a tick draws on → \"Saved\" → settles; error shakes + reverts; the tick only shows once the save truly succeeds. Built from the existing arc Button + AnimatedTick — no new dependency. Replaces the save-then-separate-toast pattern.",
    keywords: ["save", "success", "button", "morph", "tick", "feedback", "interaction audit"],
    sources: [{ path: "components/arc/button/button.tsx", note: "current button (already springs on label change)" }, { path: "components/ui/AnimatedTick.tsx", note: "current tick, reused" }, { path: IA_SRC, note: "APPROVED impl: SuccessButton" }],
    exceptions: [IA_APPROVED],
    render: () => <Stage width={220}><IaSuccessButton run={() => new Promise((res) => setTimeout(() => res(true), 500))} /></Stage>,
  },
  {
    id: "ia-icon-morph-chevron", name: "Chevron / caret morph", category: "navigation", status: "not-reviewed", conformance: "canonical",
    summary: "APPROVED. Disclosure arrows rotate smoothly rather than flipping — matching the Accordion, which already does it. Consistency rollout via MorphIcon / an eased rotate.",
    keywords: ["chevron", "caret", "arrow", "morph", "rotate", "disclosure", "interaction audit"],
    sources: [{ path: "components/ui/Accordion.tsx", note: "current — already rotates (reference)" }, { path: IA_SRC, note: "APPROVED impl: MorphIcon / eased rotate" }],
    exceptions: [IA_APPROVED],
    render: () => <Stage width={200}><IaMorphToggle a={<CaretDown size={18} />} b={<CaretDown size={18} style={{ transform: "rotate(180deg)" }} />} /></Stage>,
  },
  {
    id: "ia-icon-morph-copy", name: "Copy → Copied (icon morph)", category: "buttons", status: "not-reviewed", conformance: "canonical",
    summary: "APPROVED. Copy-link controls crossfade the clipboard icon to a tick and briefly tint green — a felt confirmation for an action with no other visible result. Replaces the plain text swap.",
    keywords: ["copy", "copied", "clipboard", "morph", "tick", "interaction audit"],
    sources: [{ path: "components/account/client-portal/PreviewPortalLink.tsx", note: "current — text swap" }, { path: "components/account/client-portal/AgentDemoLink.tsx", note: "current" }, { path: IA_SRC, note: "APPROVED impl: MorphIcon" }],
    exceptions: [IA_APPROVED],
    render: () => <Stage width={220}><IaCopyDemo /></Stage>,
  },
  {
    id: "ia-collapse", name: "Expand/collapse grows in place (Collapse)", category: "cards", status: "not-reviewed", conformance: "canonical",
    summary: "APPROVED. Expandable cards grow smoothly to fit new content (grid-template-rows 0fr→1fr) instead of popping in and snapping the layout. Formalises the pattern a few components already use.",
    keywords: ["expand", "collapse", "accordion", "grow", "continuity", "grid-rows", "interaction audit"],
    sources: [{ path: "components/chain/ChainSidePanel.tsx", note: "current — grid-rows (good reference)" }, { path: IA_SRC, note: "APPROVED impl: Collapse" }],
    exceptions: [IA_APPROVED],
    render: () => <Stage width={320}><IaCollapseDemo /></Stage>,
  },
  {
    id: "ia-row-exit", name: "List row removal — collapse + fade", category: "rows", status: "not-reviewed", conformance: "canonical",
    summary: "APPROVED. A removed row fades + slides out and the list settles, instead of snapping. Reuses the existing agent-row-exit keyframe, applied consistently.",
    keywords: ["list", "row", "remove", "exit", "fade", "continuity", "interaction audit"],
    sources: [{ path: "app/agent/styles/agent-system.css", note: "current — agent-row-exit keyframe exists" }, { path: "components/account/v2/TeamListViewPlain.tsx", note: "consumer" }, { path: IA_SRC, note: "APPROVED behaviour" }],
    exceptions: [IA_APPROVED],
    render: () => <Stage width={300}><IaListDemo /></Stage>,
  },
  {
    id: "ia-optimistic-toggle", name: "Optimistic toggle with rollback", category: "toggles", status: "not-reviewed", conformance: "canonical",
    summary: "APPROVED. Switches flip instantly and quietly revert with an inline error if the save fails — responsive without risking data integrity. Standardises the BusinessInviteMode pattern across autosave toggles.",
    keywords: ["optimistic", "toggle", "switch", "rollback", "revert", "perceived performance", "interaction audit"],
    sources: [{ path: "components/account/client-portal/BusinessInviteMode.tsx", note: "current — already optimistic+revert (reference)" }, { path: "components/account/client-portal/AutoInviteToggle.tsx", note: "consumer to standardise" }, { path: IA_SRC, note: "APPROVED behaviour" }],
    exceptions: [IA_APPROVED],
    render: () => <Stage width={260}><IaOptimisticDemo /></Stage>,
  },
  {
    id: "ia-frequency", name: "Frequency-scaled motion", category: "motion", status: "not-reviewed", conformance: "canonical",
    summary: "APPROVED. The more often an action is performed, the less it animates: very-frequent → near-instant, down to rare/significant → the expressive treatment. Keeps the 520ms bloom for page loads off repeated controls.",
    keywords: ["frequency", "motion", "duration", "speed", "bloom", "interaction audit"],
    sources: [{ path: "design/tokens.ts", note: "motion durations" }, { path: "docs/reference/MOTION_GUIDE.md", note: "add a frequency table" }, { path: IA_SRC, note: "APPROVED guidance" }],
    exceptions: [IA_APPROVED],
    render: () => <Stage width={320}><IaSpeedTable /></Stage>,
  },
  {
    id: "ia-motion-scale", name: "Named motion speed scale", category: "motion", status: "not-reviewed", conformance: "canonical",
    summary: "APPROVED. A small named set of four speeds — instant 0 · fast 120 · base 200 · deliberate 280 — tied to how often an action happens, so motion is consistent and nobody picks a number by hand. A naming layer on top of the existing tokens.",
    keywords: ["motion", "tokens", "scale", "duration", "easing", "consistency", "interaction audit"],
    sources: [{ path: "design/tokens.ts", note: "current motion object — durations ad-hoc" }, { path: "docs/reference/MOTION_GUIDE.md", note: "add the named scale" }, { path: IA_SRC, note: "APPROVED impl: MOTION scale" }],
    exceptions: [IA_APPROVED],
    render: () => <Stage width={320}><IaSpeedTable /></Stage>,
  },
  {
    id: "ia-reduced-motion", name: "Universal reduced-motion gate", category: "motion", status: "not-reviewed", conformance: "canonical",
    summary: "APPROVED. One shared check (useReducedMotionPref + the CSS media rule) so every animation calmly stops for anyone who has turned on reduce-motion. Consolidates the ~8 places that handle it today into one.",
    keywords: ["reduced motion", "accessibility", "a11y", "prefers-reduced-motion", "wcag", "interaction audit"],
    sources: [{ path: "app/agent/styles/agent-system.css", note: "current — partial reduced-motion handling" }, { path: IA_SRC, note: "APPROVED impl: useReducedMotionPref" }],
    exceptions: [IA_APPROVED],
    render: () => <Stage width={260}><IaReducedDemo /></Stage>,
  },
];

// Icon reference (critique #254) — the full catalogue of every library icon used
// in the app, each with a plain-English note of where it lives. Driven off the
// audited Icon Lab inventory (see IconCatalog), so it reuses the existing audit
// rather than a parallel list.
const ICON_ENTRIES: ComponentEntry[] = [
  {
    id: "icon-catalogue",
    name: "Icon catalogue: every icon used in the app",
    category: "iconography",
    status: "approved",
    conformance: "canonical",
    summary: "Every library icon (Phosphor + Lucide) used across the app, grouped by where it lives, each with its file/usage counts. Search by name or area; hover for the files it appears in; click to copy the name.",
    keywords: ["icon", "icons", "phosphor", "lucide", "glyph", "catalogue", "reference", "where used"],
    sources: [
      { path: "app/dev/icon-lab/data/inventory.generated.ts", note: "audited source of truth (reused, not re-derived)" },
      { path: "components/icons/ph.tsx", note: "the app's icon shim over @phosphor-icons/react" },
    ],
    render: (ctx) => <IconCatalog theme={ctx.theme} />,
  },
];

export const COMPONENTS: ComponentEntry[] = [...FOUNDATION_ENTRIES, ...FOUNDATION_TOKENS, ...LOGIN_ENTRIES, ...REGISTER_ENTRIES, ...GAP_ENTRIES, ...AUTH_COMPLETION_ENTRIES, ...MODAL_ENTRIES, ...EMPTY_ENTRIES, ...HUB_ENTRIES, ...REMINDERS_ENTRIES, ...ENQUIRIES_ENTRIES, ...TODO_ENTRIES, ...COMMS_ENTRIES, ...AUTOEMAILS_ENTRIES, ...COMPOSE_ENTRIES, ...TRUST_ENTRIES, ...CHOICE_ENTRIES, ...STAR_ENTRIES, ...PRIMITIVES_ENTRIES, ...FILE1_ENTRIES, ...FILE2_ENTRIES, ...FILE3_ENTRIES, ...FILE4_ENTRIES, ...FILE5_ENTRIES, ...FILE6_ENTRIES, ...FILE7_ENTRIES, ...FILE8_ENTRIES, ...FILE9_ENTRIES, ...FILE10_ENTRIES, ...SET1_ENTRIES, ...SET2_ENTRIES, ...SET3_ENTRIES, ...SET4_ENTRIES, ...SET5_ENTRIES, ...SET6_ENTRIES, ...SET7_ENTRIES, ...SET8_ENTRIES, ...P3A_ENTRIES, ...P3B_ENTRIES, ...P3C_ENTRIES, ...P3D_ENTRIES, ...P3E_ENTRIES, ...P3F_ENTRIES, ...P3G_ENTRIES, ...P3H_ENTRIES, ...P4_ENTRIES, ...P5_ENTRIES, ...P6_ENTRIES, ...IA_ENTRIES, ...ICON_ENTRIES];

export function entriesFor(categoryId: string): ComponentEntry[] {
  return COMPONENTS.filter((c) => c.category === categoryId);
}

export const REVIEWED_COUNT = COMPONENTS.length;

/* ── Library search ───────────────────────────────────────────────────────────
   Finds entries (and empty categories) by any descriptive word — name, summary,
   keywords, variants, states, sources, exceptions, plus the area/category it
   lives in. Colour synonyms are folded in (orange ⇄ coral, and #FF6B4A) so a
   reviewer can type what they see. All typed words must match (AND). */

function locate(categoryId: string): { areaId: string; areaLabel: string; categoryLabel: string } | null {
  for (const a of AREAS) {
    const c = a.categories.find((c) => c.id === categoryId);
    if (c) return { areaId: a.id, areaLabel: a.label, categoryLabel: c.label };
  }
  return null;
}

function haystack(e: ComponentEntry, loc: { areaLabel: string; categoryLabel: string } | null): string {
  const parts: string[] = [e.name, e.summary ?? "", ...(e.keywords ?? [])];
  e.variants?.forEach((v) => parts.push(v.label, v.note ?? ""));
  e.states?.forEach((s) => parts.push(s.label));
  e.sources?.forEach((s) => parts.push(s.path, s.note ?? ""));
  e.exceptions?.forEach((x) => parts.push(x.title, x.detail, x.source ?? ""));
  if (loc) parts.push(loc.areaLabel, loc.categoryLabel);
  let h = parts.join(" · ").toLowerCase();
  // Colour synonyms so "orange" finds coral and vice-versa.
  if (h.includes("coral") || h.includes("#ff6b4a") || h.includes("#e55b3d")) h += " orange";
  if (h.includes("orange")) h += " coral";
  return h;
}

export interface SearchHit {
  kind: "entry" | "category";
  areaId: string;
  areaLabel: string;
  categoryId: string;
  categoryLabel: string;
  title: string;
  sub?: string;
  status?: ComponentEntry["status"];
}

export function searchLibrary(query: string): SearchHit[] {
  const terms = query.toLowerCase().split(/\s+/).map((t) => t.trim()).filter(Boolean);
  if (!terms.length) return [];

  const hits: SearchHit[] = [];

  // Entries first — the useful hits.
  for (const e of COMPONENTS) {
    const loc = locate(e.category);
    const hay = haystack(e, loc);
    if (terms.every((t) => hay.includes(t))) {
      hits.push({
        kind: "entry",
        areaId: loc?.areaId ?? "",
        areaLabel: loc?.areaLabel ?? "",
        categoryId: e.category,
        categoryLabel: loc?.categoryLabel ?? e.category,
        title: e.name,
        sub: e.summary,
        status: e.status,
      });
    }
  }

  // Then any category whose own name matches — so "z-index" jumps there even
  // before it has entries.
  for (const a of AREAS) {
    for (const c of a.categories) {
      const hay = `${c.label} ${c.blurb ?? ""} ${a.label}`.toLowerCase();
      if (terms.every((t) => hay.includes(t))) {
        hits.push({ kind: "category", areaId: a.id, areaLabel: a.label, categoryId: c.id, categoryLabel: c.label, title: c.label });
      }
    }
  }

  return hits;
}
