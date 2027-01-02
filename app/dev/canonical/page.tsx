import { Arrival } from "@/components/auth/Arrival";
import {LastUsed} from "@/components/auth/Providers";
import { AuthInputSpecimen, FloatingLabelInputSpecimen, FutureGlassSwitchSpecimen } from "./InputSpecimens";
import { AnalyticsMetricsSpecimen, AnalyticsComparisonSpecimen, AnalyticsActivitySpecimen, AnalyticsMissingFeesSpecimen, AnalyticsRiskSpecimen, AnalyticsSolicitorsSpecimen } from "./AnalyticsCardSpecimens";
import { ChainStepsSpecimen, ChainChecklistSpecimen, ChainSummaryCardSpecimen, ChainPortfolioCardSpecimen, ChainSetupCardSpecimen, ChainFreeCardSpecimen, ChainCheckInsCardSpecimen, ChainPushCardSpecimen } from "./ChainsCardSpecimens";
import { FilesPortfolioCardSpecimen, FilesTableCardSpecimen } from "./FilesCardSpecimens";
import { clientExamples } from "./client-library";
import { sections as appointmentSections } from "./appointments/examples";
import { ContextualPillExample, ClientCardSpecimen, WorkspacePreview } from "./ClientCardSpecimen";
import { AgencySpecimen } from "./AgencySpecimen";
import { ClientTeamSpecimen } from "./ClientTeamSpecimen";
import { ClientsSpecimen } from "./ClientsSpecimen";
import { WelcomeSpecimen, AutomationInformationSpecimen } from "./WelcomeSpecimen";
import { AutomationRowSpecimen, AutomationInspectionSpecimen, AutomationStatusCard, AutomationUpcomingCard, AutomationAttentionCard, AutomationBySaleCard, AutomationDispatchCard, AutomationEstimatesCard, AutomationPastCard, AutomationUndatedCard, AutomationSentTodayCard, AutomationHistoryCard, AutomationProblemsCard, AutomationDeliveryCard, AutomationActivityCard, AutomationCoverageSpecimen, AutomationFilesCard, AutomationPerformanceCard, AutomationHealthCard } from "./AutomationCardSpecimens";
import { AutomationExportSpecimen } from "@/app/dev/components/align/library/AutomationSpecimen";
import { UpdatesPropertyCardSpecimen } from "./UpdatesCardSpecimens";
import { TodoProgressMeterSpecimen, TodoProgressCardSpecimen, TodoTaskCollectionCardSpecimen, TodoUpcomingCardSpecimen, TodoRequestsCardSpecimen, TodoReviewsCardSpecimen } from "./TodoCardSpecimens";
import { SortableHeadingSpecimen, CompletionScheduleCardSpecimen, CompletionPerformanceCardSpecimen, CompletionJourneyCardSpecimen, CompletionCollectionCardSpecimen, CompletionTodayCardSpecimen } from "./CompletionCardSpecimens";
import { EnquiryQueueRowsSpecimen, EnquiryNavigationSpecimen, EnquiryContactsSpecimen, EnquiryContactPopoverSpecimen, EnquiryActivityToggleSpecimen, EnquirySummaryCardSpecimen, EnquiryQueueCardSpecimen, EnquiryDetailCardSpecimen, EnquirySplitButtonSpecimen, EnquiryActionClusterSpecimen, EnquiryEmailPreviewSpecimen, EnquiriesLoadingSpecimen, RatioMeterSpecimen, AddSolicitorModalSpecimen, AddFirmModalSpecimen, EnquiryRefreshRecoverySpecimen, EnquiryPartialSuccessSpecimen } from "./EnquiriesCardSpecimens";
import { HubCareSpecimen } from "./HubCareSpecimen";
import { AgendaSpecimen, ChainActionsSpecimen } from "./HubWorkSpecimens";
import { HubOperationalSectionSpecimen, RiskOperationalSpecimen, MortgageOperationalSpecimen, FilingOperationalSpecimen, ReviewsOperationalSpecimen, QuietOperationalSpecimen } from "./HubOperationalSpecimens";
import { DateField } from "@/components/ui/DateField";
import { Input } from "@/components/arc/input/input";
import { AgentTextarea } from "@/components/ui/AgentTextarea";
import { Button } from "@/components/arc/button/button";
import { AccountPrimaryButton } from "@/components/ui/AccountPrimaryButton";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { getDesignAlignment, getFutureglassApprovals, isExperimentalAppearanceAuthorized } from "@/lib/agent/experimental-appearance";
import "@/app/dev/futureglass/futureglass.css";
// Load the real agent-app stylesheet too, so /canonical renders inputs, buttons
// and fields exactly as production does (the .agent-input coral border, the
// .agent-btn system, etc.). Without this, /canonical under-shows the real look
// and misleads — it must mirror what actually ships.
import "@/app/agent/styles/agent-system.css";
import "@/app/agent/styles/themes.css";
import "@/app/agent/styles/agent-system.css";
import { resolveAgentSession } from "@/lib/agent-session";
import { appColourCss } from "@/lib/agent/brand-theme";
import { CanonicalTheme, CanonicalContent } from "./CanonicalTheme";
import { FoundationsView } from "./FoundationsView";
import { OverlaysView } from "./OverlaysView";
import {ClientCareSpecimen} from "./ClientCareSpecimen";
import { HubImmersive } from "./HubImmersive";
import { PageImmersiveSwitch } from "./PageImmersiveSwitch";
import "@/app/agent/styles/shell-futureglass.css";
import { NavigationMenuSpecimen } from "./NavigationMenuSpecimen";
import { NavigationVisibilitySpecimen } from "./NavigationVisibilitySpecimen";
import { ReminderPropertyHeaderSpecimen, ReminderRowSpecimen } from "./RemindersRowSpecimens";
import { RemindersAttentionCardSpecimen, RemindersUpcomingCardSpecimen, RemindersAutopilotCardSpecimen, RemindersChasedCardSpecimen, RemindersSnoozedCardSpecimen, RemindersEnquiryCardSpecimen, RemindersSnoozedGroupSpecimen } from "./RemindersCardSpecimens";
import { SnoozeQuickChoicesSpecimen, ReminderAutopilotSpecimen, ReminderChaseDrawerSpecimen, ReminderDateConfirmationSpecimen, ReminderLongContextSpecimen } from "./RemindersWorkflowSpecimens";
import { CountBadge } from "@/components/ui/CountBadge";
import { SectionDisclosurePatternSpecimen, ActivityPatternSpecimen, CollectionsPatternSpecimen, DateActionPatternSpecimen, ActionMenuPatternSpecimen, FilterPatternSpecimen, SearchPatternSpecimen, SortPatternSpecimen, SummaryFiltersPatternSpecimen, TravellingTabsPatternSpecimen } from "./PatternSpecimens";
import { RoleAvatarSpecimen } from "@/app/dev/components/align/library/RoleAvatarSpecimen";

import { NotificationsSpecimen, RefreshSpecimen, TopBarFeedbackSpecimen, TopBarPrimaryActionSpecimen } from "./TopBarSpecimens";

import { HubAttentionMoreSpecimen, HubAttentionPropertySpecimen, PropertyThumbSpecimen, HubAttentionRequirementSpecimen, HubReminderActionsSpecimen, HubEmptyPopoverSpecimen, PersonPickerSpecimen } from "./HubAttentionSpecimens";

import { NeutralCardEmpty, PositiveEmpty, PositiveEmptyIcon } from "@/app/dev/components/align/hub/states";

import { FullAttentionSpecimen, FullDiarySpecimen, FullWeatherSpecimen } from "./HubCardSpecimens";

import { WeeklyExchangesSpecimen, FullPipelineSpecimen, PipelineExchangeTrendSpecimen, PipelineStagesSpecimen } from "./PipelineSpecimens";

import {
  PipelineOutlookSpecimen, ForecastBarsSpecimen, FullActivitySpecimen, FullForecastSpecimen, FullServiceSplitSpecimen, FullWinsSpecimen, FullYourClientsSpecimen,
  ServiceSplitChartSpecimen, ServiceSplitLegendSpecimen,
} from "./LowerHubSpecimens";

import { ClockCounterClockwise } from "@phosphor-icons/react/dist/ssr";

import { CalendarDateReplay, ReducedMotionPreview, ReplayPreview } from "./ReplayPreview";

import { CHART_PRESENTATION_RULES } from "@/app/dev/components/align/standards";

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { CanonicalViews } from "./CanonicalViews";
import { CANONICAL_PAGE_VIEWS, type CanonicalView } from "./views";
import { DesignRules } from "./DesignRules";
import { IntroCallNotesSpecimen } from "./IntroCallNotesSpecimen";
import { McpConsentSpecimen } from "./McpConsentSpecimen";
import { SendingAddressSpecimen } from "./SendingAddressSpecimen";
import { CANONICAL_INDEX } from "./discovery";
import { CanonicalAcceptance, type CanonicalRegistration } from "./CanonicalAcceptance";

export const metadata = { robots: { index: false, follow: false } };

type Specimen = {
  id: string;
  title: string;
  example: ReactNode;
  wide?: boolean;
  replay?: boolean;
  usage: string;
  implementation: string;
};

// Add each approved example here using the same component the application renders.
const workspacePreviews:Specimen[]=[
  { id: "clients-team", title:"Clients · Team and settings", example:<ClientTeamSpecimen/>, wide:true, usage:"Simulate role changes and paid seat confirmation.", implementation:"BusinessWorkspace" },
  { id: "clients-portfolio", title: "Clients · Portfolio", example: <ClientsSpecimen/>, wide:true, usage:"Hover to preview an agency. Choose a segment or use the agency menu to keep a selection. Use the arrow keys to move between segments.", implementation:"FutureClients" },
  { id: "agency-overview", title: "Client agency · Overview", example: <AgencySpecimen tab="Overview"/>, wide:true, usage:"Review overview with simulated agency data and actions.", implementation:"FutureAgency" },
  { id: "agency-fees", title: "Client agency · Fees & invoices", example: <AgencySpecimen tab="Fees & invoices" examples={["Flat","Tiered","Percentage","Tenure","Unconfigured pricing","Initial save fails","Save fails","Historical","Partial data","Zero fees","Unknown terms","Invoice ready","Invoice loading","Invoice unavailable","Invoice sent","Invoice failure","Missing recipient","Missing completion date","Nothing to invoice","Restricted financial access","Loading","Unavailable"]}/>, wide:true, usage:"Use simulated agency data. No external actions.", implementation:"FutureAgency" },
  { id: "agency-settings", title: "Client agency · Agency settings", example: <AgencySpecimen tab="People" examples={["Established","Setup pending","Independent","Removed","Action fails"]}/>, wide:true, usage:"Use simulated agency data. No external actions.", implementation:"FutureAgency" },
  { id: "agency-sales-compact", title: "Agency sales / Compact", example: <AgencySpecimen compact tab="Sales"/>, wide:true, usage:"Review sales with simulated agency data and actions.", implementation:"FutureAgency" },
  { id: "agency-people", title: "Client agency · People", example: <AgencySpecimen tab="People"/>, wide:true, usage:"Review contact identity, invitation status and the settings directory.", implementation:"FutureAgency" },
  { id: "agency-access", title: "Client agency · Access", example: <AgencySpecimen tab="Access"/>, wide:true, usage:"Review access with simulated agency data and actions.", implementation:"FutureAgency" },
];
const clientCards=clientExamples.filter(entry=>!entry.shared);
const specimens: Specimen[] = [
  { id: "automation-export-action", title: "Export", example: <AutomationExportSpecimen />, usage: "Download a sample CSV. Automated emails exports the current view and filters.", implementation: "AutomationExportAction" },
  ...clientExamples.filter(e=>e.shared).map(entry=>({
    id:entry.id,title:entry.title,example:<ClientCardSpecimen entry={entry}/>,
    implementation:CANONICAL_INDEX[entry.id].source+" · "+CANONICAL_INDEX[entry.id].exportName,
    usage:"Clients · "+entry.states.join(", "),wide:true
  })),
  { id: "automation-information", title: "Automation information popovers", example: <AutomationInformationSpecimen />, wide: true, usage: "Hover to preview, click or tap to keep open. Press Escape to dismiss.", implementation: "AutomationInformation" },
  { id: "welcome-automations", title: "Welcome · Previous automation preferences", example: <WelcomeSpecimen />, wide: true, usage: "Rollback reference only. Use Welcome in the left navigation for the full current journey.", implementation: "WelcomeAutomations" },
  { id: "automation-email-row", title: "Email activity row", example: <AutomationRowSpecimen />, wide: true, usage: "Compare queued, past-due, conditional and recorded delivery states.", implementation: "ScheduledEmailRow" },
  { id: "automation-email-inspection", title: "Email inspection drawer", example: <AutomationInspectionSpecimen />, usage: "Inspect a fixture email using the read-only drawer.", implementation: "EmailDetailDrawer" },
  { id: "todo-collections-menu", title: "Collections menu", example: <CollectionsPatternSpecimen />, usage: "Open Requests, Reviews or Completed from the compact To-Do navigation.", implementation: "TaskCollectionsMenu" },
  { id: "todo-progress-meter", title: "Progress meter", example: <TodoProgressMeterSpecimen />, usage: "Shows completed and remaining scheduled tasks with the shared progress bar.", implementation: "TaskProgressMeter · ProgressBar" },
  { id: "chain-check-in-progress", title: "Milestone progress disclosure", example: <ChainStepsSpecimen />, wide: true, usage: "Expand the check-in and confirm individual steps. The markers and count update together.", implementation: "CheckInProgress" },
  { id: "chain-exchange-checklist", title: "Exchange readiness checklist", example: <ChainChecklistSpecimen />, wide: true, usage: "Compare a chain waiting on a link with one ready to book exchange.", implementation: "ExchangeChecklist" },
  { id: "updates-date-disclosure", title: "Section disclosure", example: <SectionDisclosurePatternSpecimen />, usage: "Compare Updates date groups, configured chase runs and Chain structure.", implementation: "SectionDisclosure · UpdatesDayDisclosure · ConfiguredChaseRuns" },
  { id: "sortable-heading", title: "Sortable table headings", example: <SortableHeadingSpecimen />, usage: "Use text-only hover for sortable Future Glass table columns. Reserve chevron space, show it on hover, focus and touch, and rotate it when reversing the active sort. Keep property row hover separate.", implementation: "SortableHeading" },
  { id: "enquiry-summary-filters", title: "Summary filters", example: <SummaryFiltersPatternSpecimen />, usage: "Filter by enquiry status. Zero remains visible.", implementation: "EnquirySummaryFilters · CompletionSummaryFilters" },
  { id: "enquiry-sort", title: "Sort menu", example: <SortPatternSpecimen />, usage: "Compare each page’s trigger, options and selected sort.", implementation: "CollectionSortMenu" },
  { id: "files-filter-menu", title: "Filter menu", example: <FilterPatternSpecimen />, usage: "Choose filters to see the applied count. Clear resets the selection.", implementation: "CollectionFilterMenu" },
  { id: "enquiry-queue-rows", title: "Property queue rows", example: <EnquiryQueueRowsSpecimen />, usage: "Select a property and review its solicitor, age and status.", implementation: "PropertyQueueRows" },
  { id: "enquiry-navigation", title: "Property queue navigation", example: <EnquiryNavigationSpecimen />, usage: "Move through the queue with first, middle, last and single-property states.", implementation: "EnquiryQueueNavigation" },
  { id: "enquiry-ownership", title: "Solicitor ownership", example: <EnquiryContactsSpecimen />, usage: "See both solicitors, current responsibility and missing contact details.", implementation: "SolicitorOwnership" },
  { id: "enquiry-contact", title: "Contact details popover", example: <EnquiryContactPopoverSpecimen />, usage: "Inspect a solicitor’s contact information.", implementation: "ContactInfoPopover" },
  { id: "enquiry-activity", wide: true, title: "Activity timeline", example: <ActivityPatternSpecimen />, usage: "Filter monthly activity, inspect responsibility changes and open a sent email. Try long histories, empty filters and retry.", implementation: "EnquiryActivity · EnquiryTimeline · TaskActivity · UpdateEvent" },
  { id: "enquiry-activity-toggle", title: "Activity disclosure", example: <EnquiryActivityToggleSpecimen />, usage: "Switch between collapsed and expanded activity.", implementation: "EnquiryActivityToggle" },
  { id: "shared-split-button", title: "Split button", example: <EnquirySplitButtonSpecimen />, usage: "Primary action joined to a caret. Compare coral/success/neutral tones, the menu-owning and controlled-caret modes, solo and disabled.", implementation: "SplitButton · tone, menu | caretExpanded+onCaretClick, solo" },
  { id: "shared-ratio-meter", title: "Ratio meter", example: <RatioMeterSpecimen />, usage: "The one proportional meter, including the Enquiries distribution-bar config. Check balanced, single-sided, genuine zero, partial, empty, loading and unavailable; it fills the available width. Toggle the page theme for light and dark.", implementation: "RatioMeter · composes StackedBar (EnquirySummary renders it as the distribution bar)" },
  { id: "enquiry-action-cluster", title: "Row action cluster", example: <EnquiryActionClusterSpecimen />, wide: true, usage: "The enquiry row actions in Future Glass and Current. Includes Mark as chased and the canonical split button; try the menu, the armed Mark satisfied, and the busy (disabled) state.", implementation: "RowActions" },
  { id: "enquiry-email-preview", title: "Chase email preview", example: <EnquiryEmailPreviewSpecimen />, usage: "Open the sent chase true-to-inbox (glass drawer). Compare the rendered email, loading and unavailable — all demo-safe.", implementation: "EnquiryEmailPreview · fixture prop" },
  { id: "enquiry-loading", title: "Loading skeleton", example: <EnquiriesLoadingSpecimen />, wide: true, usage: "The anatomy-matched route skeleton: full or one region. Resize below 700px for the single-column + mobile-picker layout; honours reduced motion.", implementation: "EnquiriesLoading · part" },
  { id: "enquiry-add-solicitor", title: "Assign solicitor", example: <AddSolicitorModalSpecimen />, usage: "Assign an existing or new firm+handler to a sale side. Demo-safe: Add validates and confirms without a server write.", implementation: "AddSolicitorModal · fixtureSelection" },
  { id: "solicitor-add-firm", title: "Add solicitor firm", example: <AddFirmModalSpecimen />, usage: "Create a new firm + case handler, or add a handler to an existing firm. Demo-safe: the create is simulated without persisting.", implementation: "AddFirmModal · demo" },
  { id: "enquiry-refresh-recovery", title: "Refresh and selection recovery", example: <EnquiryRefreshRecoverySpecimen />, wide: true, replay: true, usage: "Review the complete workspace at phone and tablet widths. Resolve a property to check neighbour selection or the final-item empty state.", implementation: "EnquiriesTriageList · selection recovery + background refresh" },
  { id: "enquiry-partial-success", title: "Partial-success feedback", example: <EnquiryPartialSuccessSpecimen />, usage: "Review sent, logged, failed and unconfirmed feedback. The draft previews show when resending is available and when it is blocked.", implementation: "surfaceOutcome · ShellFeedbackIsland" },
  {
    id: "shared-count-badge",
    title: "Count badge",
    example: <div className="flex flex-wrap items-center gap-3">
      <span className="inline-flex items-center gap-1 text-xs"><CountBadge value={49} variant="navigation" />Navigation</span>
      <span className="inline-flex items-center gap-1 text-xs"><CountBadge value={12} variant="reminders" blurOnChange tone="danger" />Urgent</span>
      <span className="inline-flex items-center gap-1 text-xs"><CountBadge value={4} variant="reminders" blurOnChange tone="warning" />Coming up</span>
      <span className="inline-flex items-center gap-1 text-xs"><CountBadge value={0} variant="reminders" blurOnChange />None</span>
    </div>,
    usage: "Navigation uses the account accent. Reminder counts use semantic colours and can show zero.",
    implementation: "CountBadge · value, variant, tone",
  },
  {
    id: "shared-date-field",
    title: "Date picker",
    example: <DateField aria-label="Choose a date" className="agent-input" style={{ width: "100%" }} />,
    usage: "Choose a calendar date or type it using the native date segments. The placeholder is visible while the empty field is idle and clears on focus.",
    implementation: "DateField",
  },
  {
    id: "shared-floating-label-input",
    title: "Floating-label input",
    example: <FloatingLabelInputSpecimen />,
    usage: "Future Glass uses standard for forms and compact for dense tools. Focus or fill to lift the label. Current and authentication retain their existing sizing.",
    implementation: "LabelInput",
  },
  {
    id: "shared-auth-arrival",
    title: "Account confirmation",
    example: <Arrival state="created" preview="Account created" />,
    usage: "Glass sign-in and registration handoff. Choose Full journey in Auth to replay the transition, or inspect slow and recovery states.",
    implementation: "Arrival",
  },
  {
    id: "shared-auth-last-used",
    title: "Last used",
    example: <LastUsed/>,
    usage: "The last successful external sign-in method on this browser. No email or identity is shown.",
    implementation: "LastUsed",
  },
  {
    id: "shared-auth-input",
    title: "Auth input",
    example: <AuthInputSpecimen />,
    usage: "The sign-in, register and invite field: the floating-label input at its default size with the coral accent focus border. Mirrors what the auth screens render (accent + fullWidth, no size override).",
    implementation: "LabelInput · accent coral, fullWidth (auth pages)",
  },
  {
    id: "shared-future-glass-switch",
    title: "Future Glass toggle",
    example: <FutureGlassSwitchSpecimen />,
    usage: "Try the labelled switch, Exchange readiness and both disabled states.",
    implementation: "Switch",
  },
  {
    id: "shared-single-line-input",
    title: "Single-line input",
    example: <Input label="Reference" placeholder="Enter a reference" />,
    usage: "Enter one line of text.",
    implementation: "Input",
  },
  {
    id: "shared-resizable-textarea",
    title: "Resizable textarea",
    example: <AgentTextarea aria-label="Resizable notes" resizable rows={3} placeholder="Enter notes" />,
    usage: "Drag the handle to expand the field.",
    implementation: "AgentTextarea · resizable",
  },
  {
    id: "shared-fixed-textarea",
    title: "Fixed-height textarea",
    example: <AgentTextarea aria-label="Notes" rows={2} placeholder="Enter notes" />,
    usage: "Use for a short note in a compact form.",
    implementation: "AgentTextarea",
  },
  {
    id: "shared-contextual-pill", title:"Contextual action pill", example:<ContextualPillExample/>, usage:"Use a contextual pill beside a short administrative requirement. Keep the main action primary and low-emphasis utilities ghost. Use a trailing chevron for navigation and reserve processing and confirmation for mutations. Try Resend link to simulate failure and retry.", implementation:"Button · variant=contextual"
  },
  {
    id: "shared-action-buttons",
    title: "Action buttons",
    example: <div className="grid gap-3">
      {([
        ["primary", "Neutral primary", "Save changes"],
        ["secondary", "Secondary", "Preview"],
        ["ghost", "Ghost", "Cancel"],
        ["danger", "Destructive", "Remove"],
        ["outline", "Accent outline", "Manage"],
      ] as const).map(([variant, label, action]) => (
        <div key={variant} className="flex flex-wrap items-center gap-2">
          <span className="min-w-28 text-sm">{label}</span>
          <Button variant={variant} size="sm">{action}</Button>
          <Button variant={variant} size="sm" disabled>{action}</Button>
        </div>
      ))}
      <div className="hw-card max-w-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-28 text-sm">Compact secondary</span>
          <Button variant="ghost" size="sm" data-compact-secondary>Assign</Button>
          <Button variant="ghost" size="sm" data-compact-secondary disabled>Confirm</Button>
        </div>
      </div>
    </div>,
    usage: "Neutral primary leads a form. Secondary supports it, ghost is quieter, and destructive uses semantic red. Use the accent outline where an existing composition calls for it. In compact Hub rows, Assign and Confirm use the bordered secondary treatment before the editor opens.",
    implementation: "Button · primary, secondary, ghost, danger, outline",
  },
  {
    id: "shared-account-primary-button",
    title: "Account-colour primary",
    example: <div className="flex flex-wrap gap-2">
      <AccountPrimaryButton size="sm">Confirm</AccountPrimaryButton>
      <AccountPrimaryButton size="sm" disabled>Confirm</AccountPrimaryButton>
      <AccountPrimaryButton size="sm" loading>Saving</AccountPrimaryButton>
    </div>,
    usage: "White text on the exact primary colour selected in Settings. Use when an action is explicitly account-coloured.",
    implementation: "AccountPrimaryButton",
  },
  {
    id: "snooze-quick-choices",
    title: "Quick snooze choices",
    example: <SnoozeQuickChoicesSpecimen />,
    usage: "Select one of four working-day presets. The selected choice is announced to assistive technology.",
    implementation: "SnoozeQuickChoices",
  },
  {
    id: "reminders-snooze-menu",
    title: "Date action menu",
    example: <DateActionPatternSpecimen />,
    usage: "Compare reminder snooze with task scheduling. Date choices only affect the fixture.",
    implementation: "SnoozeMenu · TaskScheduleMenu",
  },
  {
    id: "reminders-action-feedback",
    title: "Top-nav action feedback",
    example: <TopBarFeedbackSpecimen />,
    usage: "Trigger a simulated outcome in the shared top bar. At compact widths the breadcrumb fades away while feedback is visible, then fades back. With reduced motion the swap is immediate.",
    implementation: "ShellFeedbackIsland",
  },
  {
    id: "reminders-autopilot-preview",
    title: "Autopilot countdown and email preview",
    example: <ReminderAutopilotSpecimen />,
    usage: "Compare scheduled and paused countdowns, then open a local email preview or its error state.",
    implementation: "AutoChasePreviewModal",
  },
  {
    id: "shared-chase-drawer",
    title: "Chase drawer",
    example: <ReminderChaseDrawerSpecimen />,
    usage: "Inspect the shared composer with fixture data. Sending, contact writes and external handoffs are disabled.",
    implementation: "ChaseDrawer",
  },
  {
    id: "shared-milestone-date-confirmation",
    title: "Milestone date confirmation",
    example: <ReminderDateConfirmationSpecimen />,
    usage: "Compare a single inline confirmation with the existing bulk date prompts. The rejection fixture keeps the selected date.",
    implementation: "InlineStepConfirmation · ConfirmMilestoneDateModal",
  },
  {
    id: "reminders-long-context",
    title: "Long reminder context",
    example: <ReminderLongContextSpecimen />,
    usage: "Review the actual reminder row when the description wraps and two people are being chased.",
    implementation: "ReminderRow",
  },
  {
    id: "reminders-property-header",
    title: "Reminders property group header",
    wide: true,
    example: <ReminderPropertyHeaderSpecimen />,
    usage: "The property photo or floorplan stays visible at every width. Hover or focus the Hub bell and envelope to see how many reminders the bulk action affects.",
    implementation: "ReminderPropertyHeader · ReminderBulkActions",
  },
  {
    id: "reminders-expanded-row",
    title: "Expanded reminder row",
    wide: true,
    example: <ReminderRowSpecimen />,
    usage: "The avatar and role identify the task. Due dates and chase history sit beneath the title. Select the title to reveal the explanation. The action buttons are shared with the Hub.",
    implementation: "ReminderRow · ReminderActiveActions",
  },
  {
    id: "reminders-search-field",
    title: "Search field",
    example: <SearchPatternSpecimen />,
    usage: "Files defines the shared Future Glass search treatment. Hover adds shadow. Focus deepens it and keeps the neutral border.",
    implementation: "SearchField · value, onChange, placeholder, ariaLabel",
  },
  {
    id: "role-avatar-fallbacks",
    title: "Profile picture fallbacks by role",
    wide: true,
    example: <RoleAvatarSpecimen />,
    usage: "The complete authoritative system: role-coloured initials (never the illustrated SVG) for agents, progressors, buyers, sellers, their solicitors (seller's → seller colour, buyer's → buyer colour, unassociated → neutral), brokers and an unknown identity; plus a loaded photo, a failing photo (shimmer then initials). Colour never carries the role alone — focus or open an avatar for the name and role.",
    implementation: "AvatarIdentity · ContactAvatar identityRole, role-avatar.css",
  },
  {
    id: "navigation-visibility-expanded",
    title: "Sales visibility · expanded",
    example: <NavigationVisibilitySpecimen labelled />,
    usage: "Place the neutral travelling selector below Search in the expanded and mobile navigation when the existing account gate permits it.",
    implementation: "FutureGlassVisibilitySelector · labelled, mode, onChange",
  },
  {
    id: "navigation-visibility-collapsed",
    title: "Sales visibility · collapsed",
    example: <NavigationVisibilitySpecimen labelled={false} />,
    usage: "Shows the active sales scope in the rail. Open the shared popover to choose a scope.",
    implementation: "FutureGlassVisibilitySelector · labelled, mode, onChange",
  },
  {
    id: "navigation-menu-pending-work",
    title: "Navigation menu button",
    example: <NavigationMenuSpecimen />,
    usage: "Open navigation explicitly. Hover reveals a hint or sections only. Try the sliding divider, the Search shortcut and the Reminders count. The mobile dot signals pending work.",
    implementation: "NavigationMenuButton · NavigationToggleIcon · SearchLauncher · ShellCount",
  },
  {
    id: "top-bar-refresh",
    title: "Refresh data",
    example: <RefreshSpecimen />,
    usage: "Refreshes the current workspace. At 1023px and above it takes the menu button’s place before the page title. At narrower widths it stays on the right. Click the example to see the disabled, spinning state.",
    implementation: "TopBarRefreshButton · refreshing, onRefresh",
  },
  {
    id: "top-bar-notifications",
    title: "Updates bell",
    example: <NotificationsSpecimen />,
    usage: "Opens recent file updates. Unread updates fill the bell in coral and display a count.",
    implementation: "AgentBellButton · count, onClick, triggerClassName",
  },
  {
    id: "top-bar-new-sale",
    title: "Top-bar primary action",
    example: <TopBarPrimaryActionSpecimen />,
    usage: "Compare New sale, Add task and Add review. The compact treatment retains the accessible name.",
    implementation: "TopBarActionButton · label, Icon, onAction. The shared top bar draws its curve on first paint and keeps actions inside the flat section at every width.",
  },
  {
    id: "hub-attention-tabs",
    title: "Travelling tabs",
    wide: true,
    example: <TravellingTabsPatternSpecimen />,
    usage: "Compare travelling tabs for status, side filters, collections and grouping. Hub compact shows the icon grid with three-digit counts.",
    implementation: "GlassTabs · AttentionTabs, ReminderSideFilter, EnquirySideFilter, CompletionTabs",
  },
  {
    id: "hub-attention-requirement",
    title: "Reminder urgency",
    example: <HubAttentionRequirementSpecimen />,
    usage: "Shows a reminder’s urgency beneath its milestone. The text carries the meaning alongside the dot.",
    implementation: "AttentionRequirement · line, urgency, label",
  },
  {
    id: "shared-property-thumb",
    title: "Property thumbnail",
    example: <PropertyThumbSpecimen />,
    usage: "Shows a property photo when available and the Future Glass floorplan when a photo is missing or fails to load.",
    implementation: "PropertyThumb · photoUrl, size",
  },
  {
    id: "hub-attention-property",
    title: "Property address link",
    example: <HubAttentionPropertySpecimen />,
    usage: "Shows the street address above the town and postcode. In Hub, it opens the property file in a new tab.",
    implementation: "AttentionPropertyLink · address, href, photoUrl",
  },
  {
    id: "hub-reminder-actions",
    title: "Reminder row actions",
    example: <HubReminderActionsSpecimen />,
    usage: "Groups Snooze, the account-coloured Chase action, and More actions for an individual reminder.",
    implementation: "ReminderRowActions · onSnooze, onChase, onMarkChased, onConfirm",
  },
  {
    id: "person-picker",
    title: "Person picker",
    example: <PersonPickerSpecimen />,
    usage: "Used in Hub’s Unassigned tab. Shows eligible people with a profile image or initials and a title or role. Selecting a person sets the draft assignee before Save.",
    implementation: "PersonPicker · Popover, PopoverMenuItem, ContactAvatar",
  },
  {
    id: "hub-attention-more",
    title: "More results link",
    example: <HubAttentionMoreSpecimen />,
    usage: "Uses the account’s primary colour. In Hub, the Reminders link opens the full list in the same tab. Surveys and Enquiries expand within their card.",
    implementation: "AttentionMoreLink · count, href",
  },
  {
    id: "hub-reminder-popover",
    title: "Action menu",
    example: <ActionMenuPatternSpecimen />,
    usage: "Compare vertical overflow triggers for Hub, single and bulk reminder actions, and the Enquiries menu with its earlier-update date picker.",
    implementation: "ReminderActionsPopover · ReminderActiveActions · ReminderBulkActions · RowActions",
  },
  {
    id: "action-popover-surface",
    title: "Blank action popover",
    example: <HubEmptyPopoverSpecimen />,
    usage: "Shows the shared popup material in light and dark mode.",
    implementation: "ActionPopoverSurface",
  },
  {
    id: "diary-positive-empty",
    replay: true,
    title: "Positive empty state",
    example: <PositiveEmpty heading="Nothing in the diary today" text="No exchanges or completions scheduled." />,
    usage: "Use when the diary has loaded and there are no exchanges or completions scheduled for today.",
    implementation: "PositiveEmpty · heading, text",
  },
  {
    id: "positive-empty-icon",
    replay: true,
    title: "Positive empty-state icon tile",
    example: <PositiveEmptyIcon />,
    usage: "The green check and its container. Pair it with a text label that explains the positive state.",
    implementation: "PositiveEmptyIcon",
  },
  {
    id: "calendar-date-tile",
    title: "Calendar date tile",
    example: <CalendarDateReplay />,
    usage: "Standalone date display using the Europe/London timezone. Today’s diary uses an action summary instead.",
    implementation: "CalendarDateTile · dateISO, size, showWeekday",
  },
  {
    id: "pipeline-stage-chart",
    replay: true,
    title: "Pipeline stage chart",
    wide: true,
    example: <PipelineStagesSpecimen />,
    usage: "Shows counts and supporting notes across the sales lifecycle. Each stage links to Files.",
    implementation: "PipelineStages · stages",
  },
  {
    id: "pipeline-weekly-exchanges",
    title: "Weekly exchange columns",
    example: <WeeklyExchangesSpecimen />,
    usage: "Select a week for its count and date range.",
    implementation: "WeeklyExchanges · values, asOf",
  },
  {
    id: "pipeline-exchange-trend",
    title: "Eight-week exchange trend",
    example: <PipelineExchangeTrendSpecimen />,
    usage: "Shows exchange activity across eight weeks. The last dot marks the latest week.",
    implementation: "PipelineExchangeTrend · values",
  },
  {
    id: "exchange-forecast-bars",
    replay: true,
    title: "Exchange forecast chart",
    wide: true,
    example: <ForecastBarsSpecimen />,
    usage: "Shows expected exchanges by week, with fees when available.",
    implementation: "ForecastBars · f",
  },
  {
    id: "service-split-donut",
    replay: true,
    title: "Service split donut",
    example: <ServiceSplitChartSpecimen />,
    usage: "Shows self-managed and team-managed files, with the active total in the centre.",
    implementation: "ServiceSplitChart · i",
  },
  {
    id: "service-split-legend",
    title: "Service split legend",
    example: <ServiceSplitLegendSpecimen />,
    usage: "Labels each series and shows its count, share and available fee information.",
    implementation: "ServiceSplitLegend · i",
  },
  {
    id: "neutral-card-empty",
    replay: true,
    title: "Neutral card empty state",
    example: <NeutralCardEmpty icon={<ClockCounterClockwise size={22} />} heading="No recent activity" text="Updates across your files will appear here as they happen." />,
    usage: "Use when a card has loaded and has no records to show.",
    implementation: "NeutralCardEmpty · icon, heading, text",
  },
];

const remindersCards = [
  { id: "reminders-card-attention", title: "Needs your attention", Component: RemindersAttentionCardSpecimen },
  { id: "reminders-card-upcoming", title: "Coming up", Component: RemindersUpcomingCardSpecimen },
  { id: "reminders-card-autopilot", title: "On autopilot", Component: RemindersAutopilotCardSpecimen },
  { id: "reminders-card-chased", title: "Chased", Component: RemindersChasedCardSpecimen },
  { id: "reminders-card-snoozed", title: "Snoozed", Component: RemindersSnoozedCardSpecimen },
  { id: "reminders-enquiry-card", title: "Enquiry escalation card", Component: RemindersEnquiryCardSpecimen },
  { id: "reminders-snoozed-group", title: "Snoozed group (Wake / Extend)", Component: RemindersSnoozedGroupSpecimen },
] as const;

const enquiriesCards = [
  { id: "enquiry-card-summary", title: "Enquiries summary", Component: EnquirySummaryCardSpecimen },
  { id: "enquiry-card-queue", title: "Property queue", Component: EnquiryQueueCardSpecimen },
  { id: "enquiry-card-detail", title: "Enquiry detail", Component: EnquiryDetailCardSpecimen },
] as const;

const completionsCards = [
  { id: "completion-card-today", title: "Completing today", Component: CompletionTodayCardSpecimen },
  { id: "completion-card-schedule", title: "Completion schedule", Component: CompletionScheduleCardSpecimen },
  { id: "completion-card-performance", title: "Completion performance", Component: CompletionPerformanceCardSpecimen },
  { id: "completion-journey", title: "Sale journey", Component: CompletionJourneyCardSpecimen },
  { id: "completion-card-collection", title: "Completion properties", Component: CompletionCollectionCardSpecimen },
] as const;

const todoCards = [
  { id: "todo-card-progress", title: "Today’s progress", Component: TodoProgressCardSpecimen },
  { id: "todo-card-collection", title: "Task collection", Component: TodoTaskCollectionCardSpecimen },
  { id: "todo-card-upcoming", title: "Coming up", Component: TodoUpcomingCardSpecimen },
  { id: "todo-card-requests", title: "Outstanding requests", Component: TodoRequestsCardSpecimen },
  { id: "todo-card-reviews", title: "Reviews", Component: TodoReviewsCardSpecimen },
] as const;

const updatesCards = [
  { id: "updates-card-property", title: "Property updates", Component: UpdatesPropertyCardSpecimen },
] as const;

const automationCards = [
  { id: "automation-card-status", title: "Automation status", Component: AutomationStatusCard, wide: false },
  { id: "automation-card-upcoming", title: "Upcoming automation", Component: AutomationUpcomingCard, wide: false },
  { id: "automation-card-attention", title: "Needs your attention", Component: AutomationAttentionCard, wide: false },
  { id: "automation-card-sales", title: "Property automation", Component: AutomationBySaleCard, wide: true },
  { id: "automation-card-dispatch", title: "Scheduled dispatches", Component: AutomationDispatchCard, wide: true },
  { id: "automation-card-estimates", title: "Chase estimates", Component: AutomationEstimatesCard, wide: true },
  { id: "automation-card-past", title: "Past scheduled time", Component: AutomationPastCard, wide: true },
  { id: "automation-card-undated", title: "Pending with no scheduled time", Component: AutomationUndatedCard, wide: true },
  { id: "automation-card-sent", title: "Sent today", Component: AutomationSentTodayCard, wide: true },
  { id: "automation-card-history", title: "Sent emails", Component: AutomationHistoryCard, wide: true },
  { id: "automation-card-problems", title: "Automation issues", Component: AutomationProblemsCard, wide: false },
  { id: "automation-card-delivery", title: "Email delivery problems", Component: AutomationDeliveryCard, wide: true },
  { id: "automation-card-activity", title: "Email activity", Component: AutomationActivityCard, wide: false },
  { id: "automation-card-coverage", title: "Automation coverage", Component: AutomationCoverageSpecimen, wide: false },
  { id: "automation-card-files", title: "Files", Component: AutomationFilesCard, wide: true },
  { id: "automation-card-performance", title: "Chase performance", Component: AutomationPerformanceCard, wide: false },
  { id: "automation-card-health", title: "Email health", Component: AutomationHealthCard, wide: false },
] as const;

const filesCards = [
  { id: "files-card-portfolio", title: "Portfolio summary", Component: FilesPortfolioCardSpecimen },
  { id: "files-card-table", title: "Property table", Component: FilesTableCardSpecimen },
] as const;

const analyticsCards = [
  { id: "hub-card-forecast", title: "Exchange forecast", Component: FullForecastSpecimen },
  { id: "hub-card-service-split", title: "Service split", Component: FullServiceSplitSpecimen },
  { id: "analytics-metrics", title: "Metrics and financial values", Component: AnalyticsMetricsSpecimen },
  { id: "analytics-comparison", title: "Proportional comparison", Component: AnalyticsComparisonSpecimen },
  { id: "analytics-activity", title: "Submission and monthly activity", Component: AnalyticsActivitySpecimen },
  { id: "analytics-missing-fees", title: "Files missing a fee", Component: AnalyticsMissingFeesSpecimen },
  { id: "analytics-risk", title: "Files at risk", Component: AnalyticsRiskSpecimen },
  { id: "analytics-solicitors", title: "Solicitor performance", Component: AnalyticsSolicitorsSpecimen },
];

const chainsCards = [
  { id: "chains-card-summary", title: "Chain portfolio summary", Component: ChainSummaryCardSpecimen },
  { id: "chains-card-portfolio", title: "Chain card", Component: ChainPortfolioCardSpecimen },
  { id: "chains-card-check-ins", title: "Check-ins", Component: ChainCheckInsCardSpecimen },
  { id: "chains-card-push", title: "Push to exchange", Component: ChainPushCardSpecimen },
  { id: "chains-card-setup", title: "Needs chain setup", Component: ChainSetupCardSpecimen },
  { id: "chains-card-free", title: "No chain", Component: ChainFreeCardSpecimen },
] as const;

const hubCards = [
  { id: "hub-card-client-care", title: "Client care", Component: HubCareSpecimen, wide: true },
  { id: "hub-card-agenda", title: "Today’s to-dos", Component: AgendaSpecimen },
  { id: "hub-card-chain-actions", title: "Chain actions", Component: ChainActionsSpecimen, wide: true },
  { id: "hub-operational-section", title: "Operational checks in Hub", Component: HubOperationalSectionSpecimen, wide: true },
  { id: "hub-operational-risk", title: "Files at risk", Component: RiskOperationalSpecimen, wide: true },
  { id: "hub-operational-mortgage", title: "Mortgage offers expiring", Component: MortgageOperationalSpecimen, wide: true },
  { id: "hub-operational-filing", title: "Needs filing", Component: FilingOperationalSpecimen, wide: true },
  { id: "hub-operational-reviews", title: "Files to review", Component: ReviewsOperationalSpecimen, wide: true },
  { id: "hub-operational-quiet", title: "Files gone quiet", Component: QuietOperationalSpecimen, wide: true },
  { id: "hub-card-attention", title: "Needs your attention", Component: FullAttentionSpecimen, wide: true },
  { id: "hub-card-diary", title: "Today’s diary", Component: FullDiarySpecimen },
  { id: "hub-card-weather", title: "Weather", Component: FullWeatherSpecimen },
  { id: "hub-card-pipeline", title: "Pipeline", Component: FullPipelineSpecimen, wide: true },
  { id: "hub-card-wins", title: "Wins", Component: FullWinsSpecimen },
  { id: "hub-card-clients", title: "Your clients", Component: FullYourClientsSpecimen },
  { id: "hub-card-activity", title: "Recent activity", Component: FullActivitySpecimen },
];

const acceptanceReports: Record<string, { title: string; path: string; read: () => Promise<string> }> = {
  hub: { title: "Hub acceptance", path: "docs/design-system/HUB_ACCEPTANCE.md", read: () => readFile(join(process.cwd(), "docs/design-system/HUB_ACCEPTANCE.md"), "utf8") },
  chains: { title: "Chains acceptance", path: "docs/design-system/CHAINS_ACCEPTANCE.md", read: () => readFile(join(process.cwd(), "docs/design-system/CHAINS_ACCEPTANCE.md"), "utf8") },
  todo: { title: "To-Do acceptance", path: "docs/FUTURE_GLASS_TODO_ACCEPTANCE.md", read: () => readFile(join(process.cwd(), "docs/FUTURE_GLASS_TODO_ACCEPTANCE.md"), "utf8") },
  "automated-emails": { title: "Automated emails acceptance", path: "docs/design-system/AUTOMATED_EMAILS_ACCEPTANCE.md", read: () => readFile(join(process.cwd(), "docs/design-system/AUTOMATED_EMAILS_ACCEPTANCE.md"), "utf8") },
};

export default async function CanonicalPage({ searchParams }: {
  searchParams: Promise<{ view?: string; discipline?: string; source?: string; report?: string; inspect?: string; theme?: string; accent?: string; width?: string; role?: string; immersive?: string; area?: string; example?: string; state?: string }>;
}) {
  if (!(await isExperimentalAppearanceAuthorized())) notFound();

  const params = await searchParams;
  if(params.view==="first-run"){
    const {FirstRunGallery}=await import("./FirstRunGallery");
    return <FirstRunGallery/>;
  }
  if(params.view==="add-sale"){
    const {SaleGallery}=await import("./SaleGallery");
    return <SaleGallery/>;
  }
  if(params.view==="welcome"){
    const {WelcomeGallery}=await import("./WelcomeGallery");
    return <WelcomeGallery/>;
  }
  if(params.view==="auth"){
    const {AuthGallery}=await import("./AuthGallery")
    return <AuthGallery/>
  }
  if (params.view === "first-looks") {
    const {default: FirstLookLab} = await import("../first-look/FirstLookLab");
    return <FirstLookLab/>;
  }
  const KNOWN_VIEWS: readonly string[] = ["foundations", "overlays", "design-rules", "acceptance", ...CANONICAL_PAGE_VIEWS];
  const view: CanonicalView = (params.view && KNOWN_VIEWS.includes(params.view) ? params.view : "components") as CanonicalView;
  // Deep-link the presentation knobs so a URL restores the exact view.
  const initialTheme = params.theme === "dark" || params.theme === "light" ? params.theme : undefined;
  const initialAccent = params.accent && ["coral", "blue", "green", "violet"].includes(params.accent) ? params.accent : undefined;
  const initialWidth = params.width && ["full", "tablet", "phone"].includes(params.width) ? params.width : undefined;
  const initialRole = params.role && ["director", "negotiator", "owner", "progressor", "tsp"].includes(params.role) ? params.role : undefined;
  const initialImmersive = params.immersive === "1";
  const { appColour } = await resolveAgentSession();
  let content = <ComponentsView view={view} />;

  if (view === "appointments") {
    const { AppointmentGallery } = await import("./appointments/AppointmentGallery");
    content = <AppointmentGallery initialArea={params.area} initialExample={params.example} initialState={params.state} />;
  } else if (view === "foundations") {
    content = <FoundationsView />;
  } else if (view === "overlays") {
    content = <OverlaysView />;
  } else if (view === "design-rules") {
    content = <DesignRules discipline={params.discipline} source={params.source} decisions={await getDesignAlignment()} />;
  } else if (view === "acceptance") {
    const [alignment, approvals] = await Promise.all([getDesignAlignment(), getFutureglassApprovals()]);
    const coverage = alignment.coverage && typeof alignment.coverage === "object"
      ? alignment.coverage as Parameters<typeof CanonicalAcceptance>[0]["coverage"] : {};
    const source = params.report && Object.prototype.hasOwnProperty.call(acceptanceReports, params.report) ? acceptanceReports[params.report] : undefined;
    const report = source ? {
      title: source.title,
      content: <Markdown remarkPlugins={[remarkGfm]}>{await source.read().catch(() => "The source is unavailable in this checkout.")}</Markdown>,
    } : undefined;
    const { AppointmentInspection } = await import("./appointments/AppointmentGallery");
    const registrations: CanonicalRegistration[] = [
      ...appointmentSections.flatMap(({ cards }) => cards.map(({ id, title }) => ({
        id, title, example: <AppointmentInspection id={id} />, kind: "Complete card" as const,
      }))),
      ...specimens.map(({ id, title, example }) => ({ id, title, example, kind: "Component" as const })),
      ...clientCards.map(entry=>({id:entry.id,title:entry.title,example:<ClientCardSpecimen entry={entry}/>,kind:"Complete card" as const})),
      ...remindersCards.map(({ id, title, Component }) => ({ id, title, example: <Component />, kind: "Complete card" as const })),
      ...enquiriesCards.map(({ id, title, Component }) => ({ id, title, example: <Component />, kind: "Complete card" as const })),
      ...completionsCards.map(({ id, title, Component }) => ({ id, title, example: <Component />, kind: "Complete card" as const })),
      ...todoCards.map(({ id, title, Component }) => ({ id, title, example: <Component />, kind: "Complete card" as const })),
      ...updatesCards.map(({ id, title, Component }) => ({ id, title, example: <Component />, kind: "Complete card" as const })),
      ...automationCards.map(({ id, title, Component }) => ({ id, title, example: <Component />, kind: "Complete card" as const })),
      ...filesCards.map(({ id, title, Component }) => ({ id, title, example: <Component />, kind: "Complete card" as const })),
      {id: "client-care-workspace",title:"Client care",example:<ClientCareSpecimen/>,kind:"Complete card" as const},
      { id: "client-care-introduction-notes", title: "Introduction notes", example: <IntroCallNotesSpecimen />, kind: "Complete card" as const },
      { id: "account-sending-address", title: "Sending addresses", example: <SendingAddressSpecimen />, kind: "Complete card" as const },
      { id: "mcp-connection-review", title: "MCP connection review", example: <McpConsentSpecimen />, kind: "Complete card" as const },
      ...analyticsCards.map(({ id, title, Component }) => ({ id, title, example: <Component />, kind: "Complete card" as const })),
      ...chainsCards.map(({ id, title, Component }) => ({ id, title, example: <Component />, kind: "Complete card" as const })),
      ...hubCards.map(({ id, title, Component }) => ({ id, title, example: <Component />, kind: "Complete card" as const })),
    ];
    content = <CanonicalAcceptance registrations={registrations.filter(({ id }) => CANONICAL_INDEX[id]?.gallery)} inspect={params.inspect} coverage={coverage} approvals={approvals} report={report} />;
  }

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: appColourCss(appColour) }} />
      <CanonicalTheme view={view} initialTheme={initialTheme} initialAccent={initialAccent} initialWidth={initialWidth} initialRole={initialRole} initialImmersive={initialImmersive}>
        <div className="flex flex-col gap-6 lg:flex-row">
          <CanonicalViews view={view} />
          <div className="min-w-0 flex-1 space-y-6"><CanonicalContent>{content}</CanonicalContent></div>
        </div>
      </CanonicalTheme>
    </>
  );
}

const componentGroups = [
  { title: "Search, sorting and filters", ids: ["reminders-search-field", "enquiry-sort", "files-filter-menu", "sortable-heading", "enquiry-summary-filters", "hub-attention-tabs", "todo-collections-menu", "automation-export-action"] },
  { title: "Inputs and buttons", ids: [...clientExamples.filter(entry=>entry.shared&&entry.group==="Inputs and buttons").map(entry=>entry.id), "shared-date-field", "shared-single-line-input", "shared-floating-label-input", "shared-auth-input", "shared-auth-last-used", "shared-auth-arrival", "shared-future-glass-switch", "shared-resizable-textarea", "shared-fixed-textarea", "shared-action-buttons", "shared-contextual-pill", "shared-account-primary-button", "shared-split-button", "snooze-quick-choices"] },
  { title: "Navigation and status", ids: [...clientExamples.filter(entry=>entry.shared&&entry.group==="Navigation and status").map(entry=>entry.id), "navigation-visibility-expanded", "navigation-visibility-collapsed", "navigation-menu-pending-work", "top-bar-refresh", "top-bar-notifications", "top-bar-new-sale", "shared-count-badge", "enquiry-navigation", "reminders-action-feedback"] },
  { title: "Identity, rows and activity", ids: [...clientExamples.filter(entry=>entry.shared&&entry.group==="Identity, rows and activity").map(entry=>entry.id), "role-avatar-fallbacks", "person-picker", "enquiry-contact", "enquiry-ownership", "enquiry-queue-rows", "enquiry-activity", "enquiry-activity-toggle", "updates-date-disclosure", "chain-check-in-progress", "chain-exchange-checklist", "automation-information", "welcome-automations", "automation-email-row", "shared-property-thumb", "hub-attention-property", "hub-attention-requirement", "reminders-property-header", "reminders-expanded-row", "reminders-long-context"] },
  { title: "Charts and empty states", ids: [...clientExamples.filter(entry=>entry.shared&&entry.group==="Charts and empty states").map(entry=>entry.id), "shared-ratio-meter", "pipeline-stage-chart", "pipeline-weekly-exchanges", "pipeline-exchange-trend", "exchange-forecast-bars", "service-split-donut", "service-split-legend", "diary-positive-empty", "positive-empty-icon", "neutral-card-empty", "calendar-date-tile", "todo-progress-meter"] },
];
const groupedIds = new Set(componentGroups.flatMap(group => group.ids));

const reviewedComponentIds = new Set([
  "reminders-search-field", "enquiry-sort", "files-filter-menu",
  "sortable-heading", "enquiry-summary-filters", "hub-attention-tabs", "todo-collections-menu",
  "automation-export-action", "shared-date-field", "shared-single-line-input",
  "shared-floating-label-input", "shared-future-glass-switch", "shared-resizable-textarea",
  "shared-fixed-textarea", "shared-action-buttons", "shared-account-primary-button",
  "snooze-quick-choices", "navigation-visibility-expanded", "navigation-visibility-collapsed",
  "navigation-menu-pending-work", "top-bar-refresh", "top-bar-notifications",
  "top-bar-new-sale", "shared-count-badge", "enquiry-navigation",
  "reminders-action-feedback", "role-avatar-fallbacks", "enquiry-contact",
  "enquiry-ownership", "enquiry-queue-rows", "enquiry-activity",
  "enquiry-activity-toggle", "updates-date-disclosure", "chain-check-in-progress",
  "chain-exchange-checklist",
]);

// The reviewed/approved tick. Curated in reviewedComponentIds above; shown on both
// the Library specimen and the matching in-page card so a signed-off component reads
// the same wherever it appears.
function CardReviewedTick({ id }: { id: string }) {
  if (!reviewedComponentIds.has(id)) return null;
  return <span className="ms-2 align-middle" style={{ color: "var(--agent-success)" }} role="img" aria-label="Reviewed">✓</span>;
}

function ComponentsView({ view }: { view: CanonicalView }) {
  return (
    <>
      {view === "components" && (<>
      <h1 className="text-xl font-semibold">Canonical components</h1>
      {[...componentGroups, { title: "Actions and workflows", ids: specimens.filter(specimen => !groupedIds.has(specimen.id)).map(specimen => specimen.id) }].map(group => (
        <section key={group.title} aria-label={group.title}>
          <h2 className="mb-3 text-lg font-semibold">{group.title}</h2>
          <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {group.ids.flatMap(id => specimens.filter(specimen => specimen.id === id)).map(({ id, title, example, usage, implementation, wide, replay }) => (
            <section key={id} id={id} aria-labelledby={`${id}-title`} className={`fg-surface min-w-0 space-y-3 rounded-xl p-3${(id === "welcome-automations" || id.startsWith("clients-")) ? " col-span-full" : wide ? " sm:col-span-2" : ""}`}>
              <h3 id={`${id}-title`} className="text-sm font-semibold">
                {title}
                <CardReviewedTick id={id} />
              </h3>
              {replay ? <ReplayPreview>{example}</ReplayPreview> : example}
              <details>
                <summary className="w-fit cursor-pointer rounded-sm text-xs text-[var(--agent-text-secondary)] focus-visible:outline-2 focus-visible:outline-offset-2">
                  Details
                </summary>
                <div className="mt-2 space-y-2">
                  <p className="text-sm">{usage}</p>
                  <code className="block break-words text-xs">{implementation}</code>
                </div>
              </details>
            </section>
          ))}
          </div>
        </section>
      ))}
      <section id="account-sending-address" aria-labelledby="sender-example-title">
        <h2 id="sender-example-title" className="mb-3 text-lg font-semibold">Account · Sending addresses</h2>
        <SendingAddressSpecimen />
      </section>
      <section id="mcp-connection-review" aria-labelledby="mcp-consent-title">
        <h2 id="mcp-consent-title" className="mb-3 text-lg font-semibold">MCP connection review</h2>
        <McpConsentSpecimen />
      </section>
      </>)}
      {view === "client-care" && <PageImmersiveSwitch immersiveView={<ClientCareSpecimen/>}>
        <section id="client-care-workspace"><h2 className="mb-4 text-lg font-semibold">Client queue and workspace <CardReviewedTick id="client-care-workspace"/></h2>
          <ClientCareSpecimen/>
        </section>
        <section id="client-care-introduction-notes">
          <h2 className="text-lg font-semibold">Introduction notes</h2>
          <IntroCallNotesSpecimen />
        </section></PageImmersiveSwitch>}
      {view === "hub" && (
      <PageImmersiveSwitch immersiveView={<HubImmersive />}>
      <section aria-labelledby="hub-card-previews">
        <h2 id="hub-card-previews" className="mb-4 scroll-mt-24 text-lg font-semibold">Hub cards</h2>
        <details className="mb-4 text-sm">
          <summary className="w-fit cursor-pointer">Chart presentation rules</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {CHART_PRESENTATION_RULES.map((rule) => <li key={rule}>{rule}</li>)}
          </ul>
          <ReducedMotionPreview />
        </details>
        <div className="grid items-start gap-6 lg:grid-cols-2">
          {hubCards.map(({ id, title, Component, wide }) => (
            <section key={id} id={id} aria-labelledby={id + "-title"} className={wide ? "min-w-0 lg:col-span-2" : "min-w-0"}>
              <h3 id={id + "-title"} className="mb-2 text-sm font-semibold">{title} preview<CardReviewedTick id={id} /></h3>
              <Component />
            </section>
          ))}
        </div>
      </section>
      </PageImmersiveSwitch>
      )}
      {view === "reminders" && (
      <section aria-labelledby="reminders-card-previews">
        <h2 id="reminders-card-previews" className="mb-4 scroll-mt-24 text-lg font-semibold">Reminders cards</h2>
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          {remindersCards.map(({ id, title, Component }) => (
            <section key={id} id={id} aria-labelledby={id + "-title"} className="min-w-0 space-y-2">
              <h3 id={id + "-title"} className="text-sm font-semibold">{title}<CardReviewedTick id={id} /></h3>
              <Component />
            </section>
          ))}
        </div>
      </section>

      )}
      {view === "enquiries" && (
      <section aria-labelledby="enquiries-card-previews">
        <h2 id="enquiries-card-previews" className="mb-4 scroll-mt-24 text-lg font-semibold">Enquiries cards</h2>
        <div className="grid items-start gap-6">
          {enquiriesCards.map(({ id, title, Component }) => (
            <section key={id} id={id} aria-labelledby={id + "-title"} className="min-w-0 space-y-2">
              <h3 id={id + "-title"} className="text-sm font-semibold">{title}<CardReviewedTick id={id} /></h3>
              <Component />
            </section>
          ))}
        </div>
      </section>

      )}
      {view === "completions" && (
      <section aria-labelledby="completions-card-previews">
        <h2 id="completions-card-previews" className="mb-4 scroll-mt-24 text-lg font-semibold">Completions cards</h2>
        <div className="grid items-start gap-6 lg:grid-cols-2">
          {completionsCards.map(({ id, title, Component }) => (
            <section key={id} id={id} aria-labelledby={id + "-title"} className={id === "completion-card-collection" ? "min-w-0 space-y-2 lg:col-span-2" : "min-w-0 space-y-2"}>
              <h3 id={id + "-title"} className="text-sm font-semibold">{title}<CardReviewedTick id={id} /></h3>
              <Component />
            </section>
          ))}
        </div>
      </section>
      )}
      {view === "clients" && (
      <section aria-labelledby="clients-card-previews" className="space-y-6">
        <h2 id="clients-card-previews" className="scroll-mt-24 text-lg font-semibold">Clients cards</h2>
        <p className="text-sm">Simulated actions only. No messages, charges or customer changes.</p>
        <nav aria-label="Clients card groups" className="flex flex-wrap gap-3 text-sm">
          {Array.from(new Set(clientCards.map(e=>e.group))).map(group=>
            <a key={group} href={"#"+clientCards.find(e=>e.group===group)!.id}>{group}</a>)}
          <a href="#clients-workspaces">Workspace previews</a>
        </nav>
        <details>
          <summary className="w-fit cursor-pointer text-sm font-semibold">Find a card or component</summary>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from(new Set(clientExamples.map(e=>e.shared?"Components":e.group))).map(group=>
              <div key={group} className="grid content-start gap-1 text-sm">
                <strong>{group}</strong>
                {clientExamples.filter(e=>(e.shared?"Components":e.group)===group).map(e=>
                  <a className="hw-quiet w-fit" key={e.id} href={"#"+e.id}>{e.title}</a>)}
              </div>)}
          </div>
        </details>
        {Array.from(new Set(clientCards.map(e=>e.group))).map(group=><section key={group}>
          <h3 className="mb-3 text-base font-semibold">{group}</h3>
          <div className="grid items-start gap-6 lg:grid-cols-2">
            {clientCards.filter(entry=>entry.group===group).map(entry=>(
              <section key={entry.id} id={entry.id} aria-labelledby={entry.id+"-title"}
                className={"min-w-0 scroll-mt-24 space-y-2 "+(["hero","header","collection","identity","properties","report","branding","sender","replies","signature","team"].includes(entry.part)?"lg:col-span-2":"")}>
                <h4 id={entry.id+"-title"} className="text-sm font-semibold"><a href={"#"+entry.id}>{entry.title}</a><CardReviewedTick id={entry.id} /></h4>
                <ClientCardSpecimen entry={entry}/>
              </section>
            ))}
          </div>
        </section>)}
        <section aria-labelledby="clients-workspaces" className="space-y-3">
          <h3 id="clients-workspaces" className="scroll-mt-24 text-base font-semibold">Clients workspace previews</h3>
          {workspacePreviews.map(({id,title,example})=><WorkspacePreview key={id} id={id} title={title}>{example}</WorkspacePreview>)}
        </section>
      </section>
      )}
      {view === "todo" && (
      <section aria-labelledby="todo-card-previews">
        <h2 id="todo-card-previews" className="mb-4 scroll-mt-24 text-lg font-semibold">To-Do cards</h2>
        <div className="grid items-start gap-6 lg:grid-cols-2">
          {todoCards.map(({ id, title, Component }) => (
            <section key={id} id={id} aria-labelledby={id + "-title"} className={id === "todo-card-collection" || id === "todo-card-reviews" ? "min-w-0 space-y-2 lg:col-span-2" : "min-w-0 space-y-2"}>
              <h3 id={id + "-title"} className="text-sm font-semibold">{title}<CardReviewedTick id={id} /></h3>
              <Component />
            </section>
          ))}
        </div>
      </section>
      )}
      {view === "updates" && (
      <section aria-labelledby="updates-card-previews">
        <h2 id="updates-card-previews" className="mb-4 scroll-mt-24 text-lg font-semibold">Updates cards</h2>
        {updatesCards.map(({ id, title, Component }) => (
          <section key={id} id={id} aria-labelledby={id + "-title"} className="min-w-0 space-y-2">
            <h3 id={id + "-title"} className="text-sm font-semibold">{title}<CardReviewedTick id={id} /></h3>
            <Component />
          </section>
        ))}
      </section>
      )}
      {view === "automated-emails" && (
      <section aria-labelledby="automation-card-previews">
        <h2 id="automation-card-previews" className="mb-4 scroll-mt-24 text-lg font-semibold">Automated emails cards</h2>
        <div className="grid items-start gap-6 lg:grid-cols-2">
          {automationCards.map(({ id, title, Component, wide }) => (
            <section key={id} id={id} aria-labelledby={id + "-title"} className={wide ? "min-w-0 space-y-2 lg:col-span-2" : "min-w-0 space-y-2"}>
              <h3 id={id + "-title"} className="text-sm font-semibold">{title}<CardReviewedTick id={id} /></h3>
              <Component />
            </section>
          ))}
        </div>
      </section>
      )}
      {view === "files" && (
      <section aria-labelledby="files-card-previews">
        <h2 id="files-card-previews" className="mb-4 scroll-mt-24 text-lg font-semibold">All / My Files cards</h2>
        <div className="grid items-start gap-6">
          {filesCards.map(({ id, title, Component }) => (
            <section key={id} id={id} aria-labelledby={id + "-title"} className="min-w-0 space-y-2">
              <h3 id={id + "-title"} className="text-sm font-semibold">{title}<CardReviewedTick id={id} /></h3>
              <Component />
            </section>
          ))}
        </div>
      </section>
      )}
      {view === "chains" && (
      <section aria-labelledby="chains-card-previews">
        <h2 id="chains-card-previews" className="mb-4 scroll-mt-24 text-lg font-semibold">Chains cards</h2>
        <div className="grid items-start gap-6">
          {chainsCards.map(({ id, title, Component }) => (
            <section key={id} id={id} aria-labelledby={id + "-title"} className="min-w-0 space-y-2">
              <h3 id={id + "-title"} className="text-sm font-semibold">{title}<CardReviewedTick id={id} /></h3>
              <Component />
            </section>

          ))}
        </div>
      </section>
      )}
      {view === "analytics" && (
      <section aria-labelledby="analytics-card-previews">
        <h2 id="analytics-card-previews" className="mb-4 scroll-mt-24 text-lg font-semibold">Analytics cards</h2>
        <PipelineOutlookSpecimen />
        <div className="mt-6 grid items-start gap-6">
          {analyticsCards.map(({ id, title, Component }) => (
            <section key={id} id={id} aria-labelledby={id + "-title"} className="min-w-0 space-y-2">
              <h3 id={id + "-title"} className="text-sm font-semibold">{title}<CardReviewedTick id={id} /></h3>
              <Component />
            </section>
          ))}
        </div>
      </section>
      )}
    </>
  );
}
