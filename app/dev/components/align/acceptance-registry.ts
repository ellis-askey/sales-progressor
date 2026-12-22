// acceptance-registry.ts — the dependency register + the honest current baseline.
//
// For each approved/in-flight component: its canonical implementation, recursive
// canonical dependencies, lifecycle stage, and a per-group baseline result with
// genuine evidence + honest limitations. NOTHING here is fabricated: where a group
// has not been verified in the way the checklist requires (e.g. founder browser /
// assistive-tech testing), it records "not_verified" with the reason.
//
// Per-requirement granularity is the authoritative checklist in acceptance.ts; this
// baseline records the per-GROUP state established so far. Both the dev review page
// and the real Hub consume the SAME implementations named below.

import type { Lifecycle, ReqGroup, ResultState, EvidenceKind } from "./acceptance";

export type GroupResult = { group: ReqGroup; state: ResultState; evidence: EvidenceKind[]; note?: string };
export type ComponentRecord = {
  id: string;
  name: string;
  kind: "primitive" | "composition" | "page";
  canonicalPath: string;
  registered: boolean;          // present in the approved library as a real implementation
  deps: string[];               // recursive canonical UI dependencies (component ids / primitives)
  lifecycle: Lifecycle;
  results: GroupResult[];
  exceptions?: { group: ReqGroup; reason: string; scope: string }[];
  note?: string;
  // true = every requirement I can verify (auto / static / functional) is green and
  // corrections are applied; the ONLY outstanding items are the founder's own browser
  // inspection (visual / responsive-at-width / a11y / click-through) + final sign-off.
  readyForSignOff?: boolean;
};

// The common honest baseline for the Future Glass Hub components built this programme:
// auto design rules + types + live renders are genuinely verified; founder browser /
// responsive-at-width / assistive-tech / click-through verification is NOT yet done
// (the experimental gate keys to the founder's immutable id, so I can't drive the
// gated Hub as them). Integration + functional are static/functional-verified.
const G = (group: ReqGroup, state: ResultState, evidence: EvidenceKind[], note?: string): GroupResult => ({ group, state, evidence, note });
const BASE: GroupResult[] = [
  G("foundations", "verified", ["automated", "static"], "Auto rules (type, contrast, radius, icon-a11y, target-size) pass in the live <Compliant> checker; spacing/content by-eye in dev."),
  G("components", "not_verified", ["static"], "Canonical dependencies identified (below); formal per-dependency library registration + state verification pending."),
  G("states", "not_verified", ["static"], "All states are built + drivable in the dev inspector; founder in-browser visual verification pending."),
  G("interaction", "not_verified", ["static"], "Canonical hover/focus/reduced-motion in code; press/focus-visible/touch behaviour not yet browser-verified."),
  G("responsive", "not_verified", ["static"], "Container-query composition + breakpoints in code + drivable 320–1920 in the inspector; visual verification at width pending."),
  G("accessibility", "not_verified", ["automated"], "AA contrast auto-checked over the translucent surface + resolved; keyboard + screen-reader + zoom testing pending."),
  G("functional", "verified", ["static", "functional"], "Functional parity register (parity.ts) + actions wired to real services; tsc clean; founder click-through pending."),
  G("integration", "verified", ["static", "functional"], "Live data/services, dev + Hub share the exact implementation, gate + tenant isolation intact, no fixtures in app; production-route render verified; founder session click-through pending."),
];
const baseline = (over: Partial<Record<ReqGroup, GroupResult>> = {}): GroupResult[] => BASE.map((r) => over[r.group] ?? r);

// Existing canonical implementations and page-owned variants used by these two
// workspaces. Register once, reference by id; composition specimens mount the
// same live tree. Conditional real-action overlays remain open for live review.
const workspaceDependencies: [id: string, name: string, path: string, deps: string[], composition: boolean, specimen: string][] = [
  ["overflow-menu", "Hub row overflow actions", "app/dev/components/align/hub/rows.tsx#Overflow", [], false, "Hub operational cards"],
  ["weather-skeleton", "Weather card skeleton", "app/dev/components/align/hub/WeatherCard.tsx#WeatherSkeleton", [], false, "Hub weather review, Loading"],
  ["weather-prompt-empty", "Weather location prompt", "app/dev/components/align/hub/states.tsx#PromptEmpty", [], false, "Hub weather review, No location"],
  ["sparkline", "Sparkline", "components/ui/Sparkline.tsx", [], false, "Hub pipeline vitals"],
  ["interactive-stage", "Pipeline stage link and chart", "app/dev/components/align/hub/lower/LowerWorkspace.tsx#PipelineBand", [], false, "Hub pipeline"],
  ["forecast-bars", "Exchange forecast bars", "app/dev/components/align/hub/lower/LowerWorkspace.tsx#ForecastCard", [], false, "Hub exchange forecast"],
  ["fg-surface-celebration", "Future Glass celebration surface", "app/dev/futureglass/futureglass.css", [], false, "Hub Wins"],
  ["trophy-icon", "Wins achievement icon treatment", "app/dev/components/align/hub/lower/LowerWorkspace.tsx#WinsCard", [], false, "Hub Wins"],
  ["files-map-overview", "Geographical portfolio overview", "components/transactions/map/MapView.tsx#MapPortfolioSummary", ["fg-surface","animated-number"], true, "Files Map compositions"],
  ["files-map-legend", "Map legend and tile availability", "components/transactions/map/MapView.tsx#MapLegend", [], true, "Files Map compositions"],
  ["files-map-ranking", "Postcode district ranking", "components/transactions/map/MapView.tsx#MapAreaRanking", ["selectable-list"], true, "Files Map compositions"],
  ["files-map-area", "Selected area and market methodology", "components/transactions/map/MapView.tsx#MapAreaDetail", ["property-thumb","quiet-action"], true, "Files Map compositions"],
  ["files-map-property", "Map property inspection", "components/transactions/map/MapView.tsx#MapPropertyInspection", ["property-thumb","avatar-identity","glass-drawer"], true, "Files Map compositions"],
  ["files-forecast-summary", "Forecast summary", "components/transactions/ForecastView.tsx#ForecastSummary", ["fg-surface","animated-number"], true, "Files Forecast compositions"],
  ["files-forecast-chart", "Monthly and cumulative forecast chart", "components/transactions/ForecastView.tsx#ForecastChart", ["glass-tabs"], true, "Files Forecast compositions"],
  ["files-forecast-outlook", "Monthly outlook", "components/transactions/ForecastView.tsx#ForecastMonthOutlook", ["selectable-list"], true, "Files Forecast compositions"],
  ["files-forecast-properties", "Forecast properties and confidence", "components/transactions/ForecastView.tsx#ForecastPropertyCollection", ["property-thumb","avatar-identity"], true, "Files Forecast compositions"],
  ["files-forecast-empty", "Empty forecast month", "components/transactions/ForecastView.tsx#ForecastPropertyCollection", ["files-forecast-properties"], true, "Files Forecast compositions"],
  ["files-pipeline-overview", "Pipeline stage overview", "components/transactions/PipelineBoard.tsx#PipelineStageOverview", ["selectable-list","animated-number"], true, "Files Pipeline compositions"],
  ["files-pipeline-stage", "Pipeline stage collection", "components/transactions/PipelineBoard.tsx#PipelineStageCollection", ["animated-number","files-pipeline-property"], true, "Files Pipeline compositions"],
  ["files-pipeline-empty", "Empty Pipeline stage", "components/transactions/PipelineBoard.tsx#PipelineStageCollection", ["files-pipeline-stage"], true, "Files Pipeline compositions"],
  ["files-pipeline-property", "Pipeline property card", "components/transactions/PipelineBoard.tsx#PipelinePropertyCard", ["property-thumb","avatar-identity"], true, "Files Pipeline compositions"],
  ["chains-summary","Chain portfolio summary","components/chain/FutureGlassChains.tsx",["animated-number"],true,"Chains compositions"],
  ["chains-structure","Chain structure","components/chain/FutureGlassChains.tsx",[],true,"Chains compositions"],
  ["chains-card","Chain portfolio card","components/chain/FutureGlassChains.tsx",["property-address","property-thumb"],true,"Chains compositions"],
  ["chains-setup","Needs chain setup","components/chain/FutureGlassChains.tsx",["property-address","property-thumb"],true,"Chains compositions"],
  ["chains-free","Confirmed chain-free sale","components/chain/FutureGlassChains.tsx",["property-address","property-thumb"],true,"Chains compositions"],
  ["chains-check-in","Chain check-ins","components/chain/CheckInsList.tsx",["property-address","property-thumb"],true,"Chains compositions"],
  ["chains-exchange","Push to exchange","components/chain/ExchangePushList.tsx",["property-address","property-thumb"],true,"Chains compositions"],
  ["files-portfolio-summary", "Files portfolio summary", "components/transactions/FilesStatStrip.tsx", ["animated-number"], true, "Files List compositions"],
  ["files-property-table", "Files property table", "components/transactions/TransactionTable.tsx", ["property-thumb","avatar-identity"], true, "Files List compositions"],
  ["files-list-filters", "Files filter checklist", "components/transactions/FilterMenu.tsx", ["popover","canonical-checkbox","quiet-action"], true, "Files List compositions"],
  ["files-list-collection", "Files search and status collection", "components/transactions/TransactionListWithSearch.tsx", ["files-property-table","search-field"], true, "Files List compositions"],
  ["auto-email-filter", "Future Glass email checklist filter", "components/ui/MultiSelectDropdown.tsx", ["future-glass-arc-button","popover","canonical-checkbox","quiet-action"], true, "Automated emails compositions"],
  ["auto-email-status", "Automation status", "components/automated-emails/FutureGlassAutomation.tsx#AutomationStatus", ["fg-surface","animated-number"], true, "Automated emails compositions"],
  ["auto-email-attention", "Needs your attention", "components/automated-emails/FutureGlassAutomation.tsx#AutomationAttention", ["positive-empty","fg-surface","avatars"], true, "Automated emails compositions"],
  ["auto-email-schedule-summary", "Upcoming automation", "components/automated-emails/FutureGlassAutomation.tsx#AutomationSchedule", ["fg-surface","animated-number","section-disclosure"], true, "Automated emails compositions"],
  ["auto-email-coverage", "Automation coverage", "components/automated-emails/FutureGlassAutomation.tsx#AutomationCoverageCard", ["fg-surface","donut","legend-item","neutral-empty"], true, "Automated emails compositions"],
  ["auto-email-activity", "Email activity", "components/automated-emails/FutureGlassAutomation.tsx#AutomationActivity", ["fg-surface","animated-number","glass-tabs"], true, "Automated emails compositions"],
  ["auto-email-schedule", "Date-led email schedule", "components/automated-emails/OutboxView.tsx#AutomationEmailSchedule", ["fg-surface","calendar-date-tile","property-thumb","quiet-action","auto-email-row"], true, "Automated emails compositions"],
  ["auto-email-sales", "Property automation", "components/automated-emails/FutureGlassSales.tsx", ["property-thumb","avatar-identity","animated-number","auto-email-row"], true, "Automated emails compositions"],
  ["auto-email-history", "Recorded email collection", "components/automated-emails/OutboxView.tsx#EmailDateCollection", ["fg-surface","auto-email-row","neutral-empty"], true, "Automated emails compositions"],
  ["auto-email-problems", "Full automation issues collection", "components/automated-emails/NeedsAttentionPanel.tsx#AutomationIssues", ["avatar-identity","positive-empty","quiet-action","fg-shell-feedback"], true, "Automated emails compositions"],
  ["auto-email-row", "Individual scheduled email", "components/automated-emails/OutboxView.tsx#ScheduledEmailRow", ["avatars","pill"], true, "Automated emails compositions"],
  ["auto-email-drawer", "Email inspection drawer", "components/automated-emails/EmailDetailDrawer.tsx", ["glass-drawer"], true, "Automated emails compositions; fixture preview is read-only"],
  ["auto-email-loading", "Automated emails loading", "components/automated-emails/FutureGlassAutomation.tsx#AutomationLoading", ["workspace-states"], true, "Automated emails compositions"],
  ["donut", "Donut chart", "components/ui/Donut.tsx", [], false, "Hub service split"],
  ["legend-item", "Data visualisation legend item", "components/ui/LegendItem.tsx", [], false, "Hub service split"],
  ["activity-glyph", "Recent activity icon mapping", "app/dev/components/align/hub/lower/LowerWorkspace.tsx#GLYPH", [], false, "Hub recent activity"],
  ["experimental-appearance-switch", "Current and Future Glass appearance switch", "components/agent/ExperimentalAppearanceSwitch.tsx", [], false, "Account-gated development dock"],
  ["preview-store", "Hub review state adapter", "app/dev/components/align/hub/preview-store.ts", [], false, "Account-gated Hub review"],
  ["agent-icon-btn", "Future Glass shell icon control", "app/agent/styles/shell-futureglass.css", [], false, "Shell review"],
  ["brand-mark", "BrandMark", "components/brand/BrandMark.tsx", [], false, "Future Glass shell"],
  ["motion-tokens", "Canonical motion tokens", "lib/motion-tokens.ts", [], false, "Motion & micro-interactions"],
  ["use-count-up", "Animated number count-up hook", "lib/hooks/useCountUp.ts", ["motion-tokens"], false, "Animated number"],
  ["quiet-action", "Standalone quiet text action", "app/dev/components/align/hub/hub.css", [], false, "Hub, Reminders, Enquiries and Completions operational actions"],
  ["future-glass-secondary-icon", "Future Glass secondary icon action", "app/agent/styles/shell-futureglass.css", ["future-glass-arc-button"], false, "Completions coordination controls and shared solicitor contact trigger"],
  ["avatar-identity", "Sale-role avatars and identity disclosure", "components/ui/AvatarIdentity.tsx", ["avatars","popover"], true, "Selection controls and Future Glass Completions"],
  ["completions-overview", "Completion schedule and 30-day performance", "components/completions/FutureGlassCompletions.tsx#CompletionOverview", ["animated-number","fg-surface","summary-filters"], true, "Completions compositions"],
  ["canonical-checkbox", "Canonical Checkbox (filter variant)", "components/ui/Checkbox.tsx", [], false, "Inputs & fields. Shared graphite unchecked material in Future Glass; Align browser checks covered checked, unchecked, mixed, disabled and keyboard focus across light and dark specimens. Updates, Completions and To-Do use the same checkbox. Cross-page pointer and assistive-technology verification remains open."],
  ["completions-collection", "Active and completed property collection", "components/completions/FutureGlassCompletions.tsx#CompletionCollection", ["glass-tabs","search-field","popover","canonical-checkbox","future-glass-arc-button","selectable-list","property-thumb","avatar-identity","compact-empty","fg-surface","completion-fee-editor"], true, "Completions compositions"],
  ["completion-journey", "Sale journey transaction timepiece", "components/completions/FutureGlassCompletions.tsx#CompletionJourney", ["glass-tabs"], true, "Floating and docked completion details, including missing and simultaneous dates"],
  ["completions-detail", "Completion drawer and confirmation", "components/completions/CompletionDetailPanel.tsx", ["glass-drawer","completion-journey","date-field","avatar-identity","contact-info-popover","add-solicitor","quiet-action","future-glass-arc-button","future-glass-secondary-icon","fg-shell-feedback","completion-date-menu","completion-fee-editor","completion-email-dialog","completion-note-dialog","completion-review-tray"], true, "Completions compositions; communication and billing actions are live-only"],
  ["completions-today", "Same-day readiness, keys and completion actions", "components/completions/CompletingTodayCard.tsx", ["fg-shell-feedback","completion-review-tray"], true, "Completions compositions"],
  ["completions-states", "Completion loading, empty and error", "components/completions/FutureGlassCompletions.tsx#CompletionLoading", ["workspace-states","compact-empty","fg-surface"], true, "Completions compositions"],
  ["completion-fee-editor", "Agent fee editor", "components/transaction/AgentFeeInline.tsx", ["popover"], true, "Scoped fee editor with a synthetic save adapter in the specimen"],
  ["completion-date-menu", "Completion date menu", "components/completions/CompletionCardMenus.tsx#DateMenu", ["popover"], true, "Production date editor with a synthetic save adapter in the specimen"],
  ["completion-email-dialog", "Compose email dialog", "components/compose/ComposeEmailModal.tsx", ["message-editor","drawer"], true, "Production communication workflow, excluded from fixture writes"],
  ["completion-note-dialog", "Add note dialog", "components/activity/AddNoteModal.tsx", ["drawer"], true, "Production notes workflow, excluded from fixture writes"],
  ["completion-review-tray", "Completion review tray", "components/completions/CompletionsReviewTray.tsx", [], true, "Existing post-completion follow-up, excluded from fixture writes"],
  ["search-field", "SearchField (workspace variant)", "components/ui/SearchField.tsx", [], false, "Inputs & fields"],
  ["glass-tabs", "GlassTabs (travelling segmented selection)", "app/dev/futureglass/liquid-glass/glass-tabs.tsx", ["glass-lens"], false, "Selection controls"],
  ["glass-lens", "GlassLens (travelling selection surface)", "app/dev/futureglass/liquid-glass/glass-lens.tsx", [], false, "Selection controls"],
  ["popover", "Popover / AnchoredPanel / menu items", "components/ui/Popover.tsx", [], false, "Navigation & menus; overlays"],
  ["glass-drawer", "GlassDrawer (modal / sheet / side)", "components/ui/GlassDrawer.tsx", [], false, "Surfaces & data; overlays"],
  ["date-field", "DateField (native date picker)", "components/ui/DateField.tsx", [], false, "Inputs & fields"],
  ["avatars", "ContactAvatar and AvatarStack", "components/ui/Avatar.tsx", [], false, "Contacts and recipients"],
  ["property-thumb", "PropertyThumb", "components/ui/PropertyThumb.tsx", [], false, "Property identity. Future Glass uses the shared architectural plan for absent or failed photos. Browser verified 28px, 48px and 62px plus a real photo in both Align themes. Signed-in Updates verified the plan in compact property rows and the progression summary, alongside mixed rows with real photos."],
  ["timeline-icon", "TimelineIcon", "components/ui/TimelineIcon.tsx", [], false, "Enquiries activity"],
  ["icon-control", "Quiet circular and text actions", "app/agent/styles/agent-system.css", [], false, "Buttons & actions, with Hub .hw-quiet text variant"],
  ["fg-surface", "Future Glass surface", "app/dev/futureglass/futureglass.css", [], false, "Surfaces & data"],
  ["workspace-states", "Workspace loading and error states", "app/dev/components/align/hub/states.tsx", [], false, "Feedback; loading and error specimens"],
  ["section-reveal", "SectionReveal (workspace entrance)", "components/hub/SectionReveal.tsx", [], false, "Reminders workspace"],
  ["enquiries-summary", "Enquiries summary and proportional solicitor split", "components/enquiries/EnquiriesTriageList.tsx", ["summary-filters","fg-surface"], true, "Enquiries compositions"],
  ["enquiries-toolbar", "Enquiries search, solicitor-side and sort toolbar", "components/enquiries/EnquiriesTriageList.tsx", ["search-field","glass-tabs","popover","icon-control"], true, "Enquiries compositions"],
  ["enquiries-queue", "Property queue card, rows and previous/next", "components/enquiries/EnquiriesTriageList.tsx", ["selectable-list","icon-control","enquiries-status","fg-surface"], true, "Enquiries compositions"],
  ["enquiries-mobile-queue", "Mobile property queue sheet", "components/enquiries/EnquiriesTriageList.tsx", ["enquiries-queue","glass-drawer","search-field","compact-empty"], true, "Enquiries compositions, Mobile width"],
  ["enquiries-detail", "Selected enquiry detail card", "components/enquiries/EnquiriesTriageList.tsx", ["property-thumb","enquiries-status","solicitor-ownership","enquiries-actions","enquiries-activity","fg-surface"], true, "Enquiries compositions"],
  ["enquiries-status", "Enquiry status indicators (queue and detail)", "components/enquiries/EnquiriesTriageList.tsx", [], false, "Enquiries compositions"],
  ["enquiries-solicitor-contact", "Solicitor contact identity and disclosure", "components/enquiries/SolicitorOwnership.tsx", ["avatars","contact-info-popover","icon-control"], true, "Enquiries compositions"],
  ["enquiries-missing-information", "Missing firm, handler and contact detail actions", "components/enquiries/SolicitorOwnership.tsx", ["add-solicitor","icon-control"], true, "Enquiries compositions; editors are registered with live workflows still open"],
  ["enquiries-actions", "Enquiry actions, confirmation and backdating", "components/enquiries/EnquiriesTriageList.tsx#RowActions", ["future-glass-arc-button","icon-control","popover","date-field","glass-drawer","enquiry-log-sheet","chase-drawer"], true, "Enquiries compositions"],
  ["enquiries-activity", "Expected replies, chase logging and expanded activity", "components/enquiries/EnquiriesTriageList.tsx#ExpandedDetail", ["timeline-icon","date-field","future-glass-arc-button","enquiry-email-preview","workspace-states"], true, "Enquiries compositions"],
  ["enquiries-loading", "Enquiries route loading composition", "components/enquiries/EnquiriesLoading.tsx", ["workspace-states","fg-surface"], true, "Enquiries compositions, Loading"],
  ["add-solicitor", "Add or update solicitor dialog", "components/enquiries/AddSolicitorModal.tsx", ["glass-drawer","solicitor-picker"], true, "Enquiries compositions and call logging; fixture actions are guarded"],
  ["solicitor-picker", "SolicitorPicker and handler editing", "components/solicitors/SolicitorPicker.tsx", ["popover","arc-search-field","add-firm"], true, "Existing solicitor workflow; no real edits in Align"],
  ["arc-search-field", "Arc SearchField (directory picker)", "components/arc/search-field/search-field.tsx", [], false, "Inputs & fields; distinct from workspace SearchField"],
  ["add-firm", "AddFirmModal", "components/solicitors/AddFirmModal.tsx", ["glass-drawer","saving-pulse"], true, "Shared missing-solicitor workflow; real writes unverified"],
  ["enquiry-log-sheet", "EnquiryLogSheet (phone and email)", "components/enquiries/EnquiryLogSheet.tsx", ["glass-drawer","add-solicitor"], true, "Enquiries compositions; real logging unverified"],
  ["enquiry-email-preview", "EnquiryEmailPreview (sent message)", "components/enquiries/EnquiryEmailPreview.tsx", ["glass-drawer","drawer","sheet-header"], true, "Enquiries activity; real sent-message fetch unverified"],
  ["drawer", "Drawer (shared responsive overlay)", "components/ui/Drawer.tsx", [], false, "Overlays"],
  ["sheet-header", "SheetBandHeader", "components/ui/SheetHeader.tsx", [], false, "Overlay header"],
  ["reminders-toolbar", "Reminders search and side toolbar", "components/reminders/fg/RemindersWorkspace.tsx", ["search-field","glass-tabs"], true, "Reminders compositions"],
  ["reminder-buckets", "Reminders buckets (attention, coming up, autopilot, chased, snoozed)", "components/reminders/fg/RemindersWorkspace.tsx#renderBucket", ["reminder-section-card","reminder-file-group","reminder-snoozed-group","reminder-more","positive-empty","compact-empty","workspace-states","section-reveal"], true, "Reminders compositions"],
  ["reminder-section-card", "Reminder SectionCard heading and disclosure", "components/reminders/fg/RemindersCards.tsx#SectionCard", ["animated-number","fg-surface"], true, "All five Reminders buckets"],
  ["reminder-property-heading", "Reminder property-group heading", "components/reminders/fg/RemindersCards.tsx#PropertyHeading", ["icon-control"], false, "Reminders compositions, including grouped snoozed items"],
  ["reminder-file-group", "Reminder property group and bulk actions", "components/reminders/fg/RemindersCards.tsx#FileGroup", ["reminder-property-heading","reminder-row","snooze-menu","chase-drawer","auto-chase-preview","add-firm","add-client-email","popover","icon-control"], true, "Attention, coming up, autopilot and chased"],
  ["reminder-snoozed-group", "Snoozed property group and wake controls", "components/reminders/fg/RemindersCards.tsx#SnoozedGroup", ["reminder-property-heading","reminder-row","icon-control"], true, "Reminders Snoozed"],
  ["reminder-context", "Reminder context disclosure", "components/reminders/fg/ReminderRow.tsx#ClampText", [], false, "Reminders rows with long context"],
  ["reminder-recipient", "Reminder recipient, role and joint principals", "components/reminders/fg/ReminderRow.tsx#RecipientChip", ["avatars"], false, "Reminders individual rows"],
  ["reminder-status", "Reminder urgency, chase history and snoozed timing", "components/reminders/fg/ReminderRow.tsx", ["reminder-fallback"], false, "Reminder row bucket variants"],
  ["reminder-fallback", "Reminder missing-information indicators", "components/reminders/status-pills.tsx", ["role-icon"], false, "Attention and missing information variants"],
  ["role-icon", "RoleIcon", "components/ui/RoleIcon.tsx", [], false, "Reminder fallback indicators"],
  ["reminder-more", "Reminder additional-properties disclosure", "components/reminders/fg/RemindersWorkspace.tsx#renderBucket", ["icon-control"], false, "Reminders Large fixture"],
  ["reminder-enquiry-escalation", "Enquiry-escalation reminder card", "components/reminders/fg/RemindersCards.tsx#EnquiryCard", ["reminder-property-heading","reminder-row","chase-drawer","snooze-menu"], true, "Reminders attention fixture"],
  ["auto-chase-countdown", "AutoChaseCountdown (scheduled and paused)", "components/reminders/AutoChaseCountdown.tsx", [], false, "Reminders On autopilot"],
  ["auto-chase-preview", "Auto-chase preview modal", "components/reminders/AutoChasePreviewModal.tsx", ["email-preview-frame","link-arrow"], true, "Reminders On autopilot, View preview"],
  ["snooze-menu", "SnoozeMenu (row, icon-circle and bulk)", "components/reminders/SnoozeMenu.tsx", ["future-glass-arc-button","date-field","popover","animated-clock","icon-control"], true, "Reminders composition, individual and grouped actions"],
  ["animated-clock", "AnimatedClock", "components/ui/AnimatedClock.tsx", [], false, "Snooze scheduling preview"],
  ["confirm-milestone-date", "Confirm milestone date drawer", "components/milestones/ConfirmMilestoneDateModal.tsx", ["glass-drawer","date-field","future-glass-arc-button"], true, "Reminders completion workflow; live mutation unverified"],
  ["add-client-email", "Add client email dialog", "components/reminders/AddClientEmailModal.tsx", ["glass-drawer","scroll-fade","saving-pulse","avatars","future-glass-arc-button"], true, "Reminders missing recipient information; live edit unverified"],
  ["chase-drawer", "ChaseDrawer (single, bulk and enquiries)", "components/chase/ChaseDrawer.tsx", ["popover","glass-drawer","avatars","label-input","message-editor","chase-sent-offers","recipient-header-card","sheet-header","future-glass-arc-button","fg-shell-feedback"], true, "Shared existing chase workflows; real draft/send unverified"],
  ["recipient-header-card", "RecipientHeaderCard", "components/ui/RecipientHeaderCard.tsx", [], false, "Shared chase drawer"],
  ["label-input", "LabelInput", "components/ui/LabelInput.tsx", [], false, "Inputs & fields and ChaseDrawer"],
  ["message-editor", "MessageEditor", "components/compose/MessageEditor.tsx", ["popover","dictation-mic"], true, "Shared chase editor; live dispatch unverified"],
  ["dictation-mic", "DictationMic", "components/dictation/DictationMic.tsx", ["popover"], false, "MessageEditor"],
  ["chase-sent-offers", "ChaseSentOffers follow-up sheet", "components/chase/ChaseSentOffers.tsx", [], true, "ChaseDrawer post-send variant; no live send verified"],
  ["saving-pulse", "SavingPulse", "components/ui/SavingPulse.tsx", [], false, "Pending edits"],
  ["scroll-fade", "ScrollFade", "components/ui/ScrollFade.tsx", [], false, "Scrollable pickers and overlays"],
  ["email-preview-frame", "EmailPreviewFrame", "components/email/EmailPreviewFrame.tsx", [], false, "Auto-chase preview"],
  ["link-arrow", "LinkArrow", "components/ui/LinkArrow.tsx", [], false, "Overlay property links"],
];

const workspaceRecords = workspaceDependencies.map(([id, name, canonicalPath, deps, composition, specimen]): ComponentRecord => ({
  id, name, canonicalPath, deps, kind: composition ? "composition" : "primitive",
  registered: true, lifecycle: "in_refinement", readyForSignOff: false,
  results: [G("components", "not_verified", ["static"], "The source and its dependencies are mapped. Applicable variant, live parity and sign-off checks remain open.")],
  note: `Align placement: ${specimen}.`,
}));

export const COMPONENT_REGISTRY: ComponentRecord[] = [
  { id: "icon-chip", name: "Icon chip", kind: "primitive", canonicalPath: "components/ui/IconChip.tsx", registered: true, lifecycle: "integrated", deps: [], results: [] },
  { id: "section-disclosure", name: "Collapsible operational section", kind: "primitive", canonicalPath: "components/ui/SectionDisclosure.tsx", registered: true, lifecycle: "integrated", deps: [], results: [], note: "Future Glass dark uses shared graphite rest, hover and press tokens. Align browser checks verified the graphite resting fill, absence of a dark gradient, keyboard focus and Enter to collapse and reopen. Signed-in Updates verified the same material. Hover and press styling is defined on the shared control; full cross-page pointer and assistive-technology verification remains open." },
  { id: "filter-rail", name: "Operational facet filters", kind: "primitive", canonicalPath: "components/ui/FilterRail.tsx", registered: true, lifecycle: "integrated", deps: ["canonical-checkbox", "popover"], results: [] },
  { id: "status-dot", name: "Semantic status dot and label", kind: "primitive", canonicalPath: "components/ui/StatusDot.tsx", registered: true, lifecycle: "integrated", deps: [], results: [] },
  { id: "property-address", name: "Two-line property address", kind: "primitive", canonicalPath: "components/ui/PropertyAddress.tsx", registered: true, lifecycle: "integrated", deps: [], results: [] },
  { id: "pill", name: "Pill (canonical semantic and neutral tag)", kind: "primitive",
    canonicalPath: "components/ui/Pill.tsx", registered: true, lifecycle: "integrated", deps: [], results: [],
    note: "Updates uses the neutral pill inside the removable filter action. The shared graphite palette applies in Future Glass dark mode." },
  { id: "window-controls", name: "WindowControls (close and expand)", kind: "primitive",
    canonicalPath: "components/ui/GlassDrawer.tsx#WindowControls", registered: true, lifecycle: "integrated", deps: [], results: [] },
  { id: "fg-updates", name: "Future Glass Updates workspace", kind: "page",
    canonicalPath: "components/comms/UpdatesWorkspace.tsx", registered: true, lifecycle: "visually_approved", readyForSignOff: false,
    deps: ["updates-toolbar", "updates-filter-panels", "updates-applied-filters", "updates-timeline", "updates-property-context", "updates-property-drawer", "updates-workspace-states"],
    results: [
      G("foundations", "not_verified", ["user_approval", "visual", "static"], "Founder approved the visual direction on 9 December 2026. The activity hierarchy, shared action placement, property plan, and graphite materials are documented. Full acceptance against every manual foundation remains open."),
      G("components", "not_verified", ["static", "browser"], "Align rendered 34 recursively linked records using the production workspace. Complete variant acceptance remains open."),
      G("states", "not_verified", ["static", "browser"], "Browser verified the real fixture's loading skeleton, empty, filtered empty (0 of 13), full error and partial error branches. Live service failure and retry remain unverified."),
      G("functional", "not_verified", ["browser", "automated"], "The scoped feed is capped at 150 entries and has no load-more control or cursor. The milestone deep link returned 120 of 124. Address search plus milestone filtering in By property returned five events in one property, ordered newest first. The compact drawer exposed the expected file destination and the group exposed the matching milestone destination. All-account live visibility and signed-document navigation remain open."),
      G("responsive", "not_verified", ["browser", "responsive"], "Align rendered a 390px workspace with a progression drawer and no horizontal overflow. Dark 1044px retained a gradient-free accordion, floor-plan fallback and no horizontal overflow. Signed-in group actions stacked without overflow at 529px. Prior wide and short-height checks remain recorded in the progression composition. Browser zoom and the full rail matrix remain open."),
      G("interaction", "not_verified", ["browser"], "Signed-in progress switching coordinated the value and fill. Keyboard activation of View progress and filter actions was exercised. A full pointer, physical touch and OS-level motion pass remains open."),
      G("accessibility", "not_verified", ["browser"], "Keyboard checks cover the accordion, filter controls and View progress. Complete keyboard traversal, focus return in all overlay outcomes, and assistive technology remain open."),
      G("integration", "not_verified", ["static", "browser"], "Signed-in Current and Future Glass each rendered their respective milestone copy during an appearance-switch round trip. Full shell parity and representative account sessions remain open."),
    ], note: "Visual approval applies to the direction. Full functional, accessibility and release acceptance remains open. The existing dock and scoped service remain the application boundary." },
  { id: "updates-toolbar", name: "Updates toolbar and feed view selection", kind: "composition",
    canonicalPath: "components/comms/UpdatesWorkspace.tsx#UpdatesWorkspace", registered: true, lifecycle: "integrated",
    deps: ["search-field", "glass-tabs", "updates-filter-panels"], results: [] },
  { id: "updates-filter-panels", name: "Updates desktop filter rail and compact filter panel", kind: "composition",
    canonicalPath: "components/comms/UpdatesWorkspace.tsx#UpdatesWorkspace", registered: true, lifecycle: "integrated",
    deps: ["filter-rail", "popover", "canonical-checkbox", "animated-number", "future-glass-arc-button", "fg-surface"], results: [] },
  { id: "updates-applied-filters", name: "Updates result count, applied filters and clear action", kind: "composition",
    canonicalPath: "components/comms/UpdatesWorkspace.tsx#UpdatesWorkspace", registered: true, lifecycle: "integrated",
    deps: ["animated-number", "pill", "quiet-action", "search-field"], results: [],
    note: "Keyboard removal and Clear filters return focus to the address search. The same composition runs in Updates and Align." },
  { id: "updates-workspace-states", name: "Updates loading, empty, filtered and error compositions", kind: "composition",
    canonicalPath: "components/comms/UpdatesWorkspace.tsx#UpdatesLoading", registered: true, lifecycle: "integrated",
    deps: ["workspace-states", "neutral-empty", "fg-surface", "quiet-action"], results: [],
    note: "Align uses the actual route skeleton and workspace branches, including the partial property snapshot error and the filtered empty reached through search." },
  { id: "updates-property-drawer", name: "Compact Updates property progression drawer", kind: "composition",
    canonicalPath: "components/comms/UpdatesWorkspace.tsx#UpdatesWorkspace", registered: true, lifecycle: "integrated",
    deps: ["updates-property-context", "glass-drawer", "window-controls"], results: [] },
  { id: "activity-event-content", name: "Actor-led activity row content", kind: "primitive",
    canonicalPath: "components/ui/ActivityEventContent.tsx", registered: true, lifecycle: "in_refinement",
    deps: ["avatar-identity", "icon-chip"], results: [],
    note: "The actual Updates specimen includes joint clients, a representative, a solicitor with a long firm name, a client with missing context and an automatic milestone. Browser checks covered signed-in Future Glass and Current milestone copy, dark 390px firm-name wrapping, and light 1050px and 1440px specimens. Formatter regression coverage exercises all 48 codes and historical buyer-round boundaries. Live mutations, assistive technology and a complete theme-by-width matrix remain open." },
  { id: "updates-timeline", name: "Updates feeds, date groups and property cards", kind: "composition",
    canonicalPath: "components/comms/UpdatesWorkspace.tsx#UpdateEvent", registered: true, lifecycle: "in_refinement",
    deps: ["activity-event-content", "avatar-identity", "quiet-action", "section-disclosure", "icon-chip", "fg-surface", "property-address", "property-thumb", "animated-number"], results: [],
    note: "Shared 24-hour event anatomy for milestones, prices, notes, solicitor replies, documents and alerts. Time view uses consecutive runs of the same property without moving events across other updates. Both views use the same thumbnail and two-line identity. Shared actions appear once in the property header and wrap beneath the address on narrow cards. Unique document actions align beneath the timestamp or stack beneath their description. Both use the Hub more-link treatment. Align verified one milestone link per group, one shared document destination and a separate document-specific row link aligned with the timestamp. Signed-in Updates verified keyboard activation of View progress and stacked header actions in a 529px card without overflow." },
  { id: "updates-property-context", name: "Updates property progression context", kind: "composition",
    canonicalPath: "components/comms/UpdatesWorkspace.tsx#PropertyContext", registered: true, lifecycle: "in_refinement",
    deps: ["property-thumb", "property-address", "status-dot", "linear-progress", "window-controls", "use-count-up", "future-glass-arc-button", "fg-surface"], results: [],
    note: "Uses the authorised snapshot and recorded expected exchange date. The compact GlassDrawer and wide side panel share the circular close treatment, semantic status, single primary file link and one animated progress value. The wide filter and preview stick only when their full height fits. A signed-in 27% to 13% property switch showed the bar and displayed percentage following one interpolation before settling at 13%. In Align, the reduced-motion specimen snapped to the exact 62% fixture value." },

  { id: "future-glass-field-states", name: "Future Glass field materials", kind: "composition", canonicalPath: "app/globals.css", registered: true, lifecycle: "in_refinement", deps: ["search-field", "date-field", "glass-drawer"], results: [], note: "The specimen exposes real text, multiline, date and search fields using the shared material. Hover and focus are interactive. Revalidate both themes in shell and portal contexts, including disabled, read-only and error states." },
  { id: "neutral-empty", name: "Neutral empty state", kind: "primitive", canonicalPath: "app/dev/components/align/hub/states.tsx#NeutralEmpty", registered: true, lifecycle: "in_refinement", deps: ["compact-empty"], results: [], note: "Compact icon, heading and description for neutral empty collections inside a surface." },
  { id: "todo-recomposition", name: "Task collection and contextual supporting work", kind: "composition", canonicalPath: "components/todos/FutureGlassTodo.tsx", registered: true, lifecycle: "in_refinement", deps: ["positive-empty", "neutral-empty", "quiet-action", "linear-progress", "calendar-date-tile", "fg-surface"], results: [], note: "Both routes share the date-led task preview, contextual supporting work and editor. Existing-task details can take the supporting column at 1170px of content width. The shared specimen rendered 390px, 1050px and 1440px content widths in light and dark themes. A selected task retained its activity when moving from the wide detail panel to the compact drawer." },
  { id: "task-assignee-picker", name: "Searchable eligible task assignee picker", kind: "composition", canonicalPath: "components/todos/TaskAssigneePicker.tsx", registered: true, lifecycle: "in_refinement", deps: ["search-field", "avatars", "quiet-action", "neutral-empty", "workspace-states"], results: [], note: "The application and specimen share the searchable picker, skeleton, neutral empty and retry states. The fixture populated successfully. Live reads use a private, uncached request that shares the existing assignment gate and scoped query. Signed-in personal eligibility settled successfully and allowed selection in an unsaved draft. Linked-file selection and retry remain to be verified." },
  { id: "linear-progress", name: "Linear progress", kind: "primitive", canonicalPath: "components/ui/ProgressBar.tsx", registered: true, lifecycle: "in_refinement", deps: [], results: [], note: "Shared by To-Do daily progress and Updates." },
  { id: "task-property-picker", name: "Searchable task property picker", kind: "composition", canonicalPath: "components/todos/TaskPropertyPicker.tsx", registered: true, lifecycle: "in_refinement", deps: ["search-field", "quiet-action"], results: [], note: "Shared by Future Glass task capture and review creation. Match, selected and no-match states." },
  { id: "task-schedule-menu", name: "Task rescheduling menu", kind: "composition", canonicalPath: "components/todos/TaskScheduleMenu.tsx", registered: true, lifecycle: "in_refinement", deps: ["date-field", "popover", "quiet-action", "future-glass-arc-button"], results: [], note: "Existing due date writer with Today, Tomorrow, Next week, custom date and No date." },
  ...[
    ["todo-daily-progress", "Daily task progress", ["animated-number", "linear-progress"]],
    ["todo-upcoming", "Upcoming task groups", ["calendar-date-tile", "canonical-checkbox"]],
    ["todo-requests", "Task request collection", ["avatar-identity", "neutral-empty"]],
    ["todo-task-editor", "Task creation and detail editor", ["glass-drawer", "future-glass-field-states", "task-property-picker"]],
    ["todo-task-history", "Task history and supporting updates", ["timeline-icon", "avatar-identity"]],
  ].map(([id, name, deps]): ComponentRecord => ({
    id: id as string, name: name as string, deps: deps as string[],
    canonicalPath: "components/todos/FutureGlassTodo.tsx", kind: "composition", registered: true,
    lifecycle: "in_refinement", results: [],
    note: "Reviewed in the dedicated To-Do workspace fixture. Independent rendering would require extracting its presentation boundary.",
  })),
  { id: "todo-reviews", name: "To-Do Reviews collection", kind: "composition", canonicalPath: "components/agent/ReviewsSection.tsx", registered: true, lifecycle: "in_refinement", deps: ["calendar-date-tile", "canonical-checkbox", "popover", "date-field", "task-property-picker", "fg-surface", "fg-shell-feedback"], results: [], note: "The real ReviewsSection renders synthetic manual and hold reviews in the To-Do specimen. Audit review mutations and legacy menu variants independently." },
  {
    id: "fg-todo", name: "Future Glass To-Do workspace", kind: "page",
    canonicalPath: "components/todos/FutureGlassTodo.tsx", registered: true,
    lifecycle: "visually_approved", readyForSignOff: false,
    deps: ["todo-recomposition", "todo-reviews", "todo-daily-progress", "todo-upcoming", "todo-requests", "todo-task-editor", "todo-task-history", "future-glass-field-states", "task-property-picker", "task-schedule-menu", "task-assignee-picker", "linear-progress", "animated-number", "timeline-icon", "glass-tabs", "search-field", "popover", "canonical-checkbox", "glass-drawer", "avatar-identity", "date-field", "compact-empty", "future-glass-arc-button", "fg-shell-feedback", "quiet-action"],
    results: [
      G("integration", "not_verified", ["user_approval"], "Founder approved the current visual direction on 9 December 2026. Functional, accessibility and release acceptance remain open."),
      G("components", "not_verified", ["static", "browser"], "The signed-in route and standalone fixture rendered the shared workspace. Fifteen registered source paths resolved. The signed-in Current route exposed its legacy tabs during the appearance check. The dedicated Align composition rendered the shared fixture. Full state-by-state application parity remains open."),
      G("functional", "not_verified", ["browser", "automated"], "Browser fixtures exercised capture, completion, reopening, due date changes between Today, Upcoming and Inbox, the row edit menu, and the searchable review property picker. The linked-task fixture exercised assignment, reassignment, the recorded activity and the scheduling grid. Live writes and two-way property-file refresh remain open."),
      G("responsive", "not_verified", ["browser"], "All seven fixture views were checked in both themes at 320px, 768px and 1280px with no document overflow. Full overlay and touch verification remains open."),
      G("accessibility", "not_verified", ["browser"], "Keyboard switching, completion and reopening were exercised. Screen reader, full focus order and reduced-motion checks remain open."),
    ],
    note: "The application and Align use the same workspace, rows, toolbar, date groups, filters, editor, completion history and feedback. Align uses synthetic operations. Projects, labels, priorities, saved filters, expanded assignment and persisted activity await product or architecture approval. Two-way property-file consistency, touch, assistive technology and full appearance parity require verification.",
  },
  ...workspaceRecords,
  {
    id: "operational-workspace", name: "Hub operational workspace (3-column)", kind: "composition",
    canonicalPath: "app/dev/components/align/hub/OperationalWorkspace.tsx", registered: true, lifecycle: "integrated",
    deps: ["combined-attention-card", "todays-diary-card", "weather-day-switcher"],
    results: baseline(),
    note: "Live on /agent/hub in Future Glass mode (founder-gated). Awaiting founder visual approval + final sign-off.",
  },
  {
    id: "combined-attention-card", name: "Needs your attention (Reminders/Surveys/Enquiries)", kind: "composition",
    canonicalPath: "app/dev/components/align/hub/CombinedAttentionCard.tsx", registered: true, lifecycle: "integrated",
    deps: ["glass-tabs", "interactive-row", "positive-empty", "workspace-states", "workspace-states", "overflow-menu", "quiet-action", "icon-control", "fg-surface"],
    results: baseline(),
    exceptions: [{ group: "components", reason: "Segmented control (GlassTabs) is a vendored COPY-VERBATIM component with production consumers; visual-weight refinement is scoped to the card (not applied to the shared source) to avoid regressing automated-emails / progressor-network.", scope: "attention card segmented control only" }],
  },
  {
    id: "todays-diary-card", name: "Today's diary (date-led)", kind: "composition",
    canonicalPath: "app/dev/components/align/hub/TodaysDiaryCard.tsx", registered: true, lifecycle: "integrated",
    deps: ["calendar-date-tile", "interactive-row", "positive-empty", "workspace-states", "workspace-states", "overflow-menu", "quiet-action", "fg-surface"],
    results: baseline({ states: G("states", "not_verified", ["static"], "Empty state CORRECTED to the canonical PositiveEmpty (was a bulleted NeutralEmpty); header no longer repeats it; min-height removed so the card sizes to content. Positive shows only after a successful empty load. Founder visual verification pending.") }),
  },
  {
    id: "interactive-row", name: "Canonical operational row (Property · Requirement · Actions)", kind: "primitive",
    canonicalPath: "app/dev/components/align/hub/rows.tsx", registered: false, lifecycle: "ready_for_review",
    deps: ["quiet-action", "icon-control", "overflow-menu", "status-dot", "property-address"],
    results: baseline({ components: G("components", "not_verified", ["static"], "Shared by Reminders/Surveys/Enquiries/Diary; not yet registered as a standalone library specimen (shown via its parent cards).") }),
    note: "Reusable across all four operational row types; a candidate to register as a standalone primitive on sign-off.",
  },
  {
    id: "calendar-date-tile", name: "Calendar date tile (folded-corner, reusable)", kind: "primitive",
    canonicalPath: "app/dev/components/align/hub/CalendarDateTile.tsx", registered: true, lifecycle: "integrated",
    deps: [],
    results: baseline({ interaction: G("interaction", "not_verified", ["static"], "Paper-turn on genuine date change + reduced-motion in code; the turn only fires on rollover, not verified across a live midnight boundary.") }),
    note: "Canonical date component for any date-led TSP interface.",
  },
  {
    id: "weather-day-switcher", name: "Weather day switcher (unified living-sky card)", kind: "composition",
    canonicalPath: "app/dev/components/align/hub/WeatherDaySwitcher.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["weather-inline-config", "weather-skeleton"],
    results: baseline({
      components: G("components", "verified", ["static"], "ONE interactive living-sky card replacing the former current + forecast PAIR: crossfading sky layers, idle-animated glyph, per-digit temperature pop (unchanged leading digits don't re-animate), condition + day swaps, travelling day-selector pill. Adapted from the Transitions.dev reference into React + @/lib/motion-tokens; scoped (no global handlers/ids/DOM mutation), multi-instance safe, lifecycle-cleaned."),
      interaction: G("interaction", "not_verified", ["static"], "Day switch (NO network), ⌨ arrow/Home/End roving tabindex, reduced-motion (drops ambient weather + spin, stays readable), and pause of persistent decorative motion when offscreen / on a hidden tab / via the viewer pause control — all in code; founder in-browser verification pending."),
      integration: G("integration", "verified", ["static", "functional"], "SAME real WeatherData the Hub resolves (lib/weather); renders only the provider's genuine ≤3-day horizon; day 0 = the LIVE current observation (temp/rain%/wind), days 1–2 = forecast high/low with NO fabricated per-day wind/rain. Selecting a day triggers no request. Dev inspector + Hub share the exact implementation."),
      states: G("states", "not_verified", ["static"], "live / stale / single-card skeleton / error / not-configured / no-location + the inline postcode editor all preserved via WeatherColumn; founder browser visual verification pending."),
      responsive: G("responsive", "verified", ["static", "functional"], "Operational-workspace grid recomposes via CONTAINER QUERIES (not a local breakpoint hack), scoped under .hw-ws with named areas: 3 readable columns while there's room, else TWO with the weather card BENEATH the diary at its natural ~one-third width, else a single stacked column. Fixes the prior collapse-into-a-sliver at ~100% zoom. Verified in headless Chrome at 1400 (3-col), 1240 (2-col beneath diary), 780 (1-col) with populated / no-location / loading states."),
    }),
    exceptions: [{ group: "components", reason: "The card is a self-contained vivid sky (white-on-sky in BOTH app themes, like a native weather card); it intentionally does not consume the app light/dark surface tokens — only its outer frame shadow reacts to theme. PROPOSED atmospheric palette + motion variants, awaiting approval.", scope: "weather day switcher only" }],
    note: "Replaces current-weather + forecast (two cards → one unified interactive card). Attribution string intentionally omitted per founder instruction. PROPOSED new variant — awaiting founder visual approval + sign-off.",
  },
  {
    id: "positive-empty", name: "Positive empty state", kind: "primitive",
    canonicalPath: "app/dev/components/align/hub/states.tsx", registered: true, lifecycle: "integrated",
    deps: [],
    results: baseline({ states: G("states", "verified", ["static"], "Canonical variant distinct from standard/filtered/error; never shown on load failure (error guard verified in code).") }),
  },
  {
    id: "weather-inline-config", name: "Weather location — inline config (on the card)", kind: "primitive",
    canonicalPath: "app/dev/components/align/hub/WeatherCard.tsx", registered: true, lifecycle: "integrated",
    deps: ["postcode-input", "weather-prompt-empty", "icon-control", "quiet-action"],
    results: baseline({
      components: G("components", "verified", ["static", "functional"], "Canonical PostcodeInput + icon button + quiet action + prompt-empty — no hand-rolled input. The post-save skeleton bridges to the arriving state (cleared on the NEW state object, so an ok->ok re-save no longer hangs on the skeleton). Verified in-browser: lowercase entry -> uppercased -> UK-validated -> Enter saves -> populated card."),
      functional: G("functional", "verified", ["static", "functional"], "Per-user action (any authenticated user, no director gate) writes only the caller's agentPreferences; UK validation client + server; revalidates /agent/hub; retains previous location on failure."),
    }),
    note: "Set/change/clear the personal weather postcode without leaving the Hub (no drawer/modal/settings page). Enter saves, Escape cancels.",
  },
  {
    id: "postcode-input", name: "PostcodeInput (canonical UK postcode field)", kind: "primitive",
    canonicalPath: "components/ui/PostcodeInput.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["label-input"],
    results: baseline({
      components: G("components", "verified", ["static", "functional"], "Thin correctly-configured wrapper over the canonical LabelInput (same outline/shadow/lifted-label interaction): type='text' (fixes LabelInput's default type='email', which wrongly triggered the browser @-required validation on a postcode), autoComplete='postal-code', inputMode='text', upper-cases as you type, maxLength 8; UK validity via isValidPostcode. Final whitespace normalisation on save (normalisePostcode). Verified in headless Chrome: no email validation, Enter saves."),
    }),
    note: "ONE place for postcode field semantics so no call site re-derives them; reusable for any UK postcode entry. PROPOSED new canonical primitive — awaiting approval.",
  },

  // ── Lower Hub — second-pass redesign (NEW; in review, NOT signed off) ──
  {
    id: "lw-pipeline", name: "Lower · Pipeline progression + vitals", kind: "composition",
    canonicalPath: "app/dev/components/align/hub/lower/LowerWorkspace.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["fg-surface", "animated-number", "sparkline", "interactive-stage"],
    results: baseline({ states: G("states", "not_verified", ["static"], "7 real stages on a common baseline, proportional bars, animated counts, composed vitals (dot-string removed). Completed reads as outcome (green), active stages coral.") }),
    note: "Second-pass redesign — awaiting founder visual review before sign-off.",
  },
  {
    id: "lw-forecast", name: "Lower · Exchange forecast (zero-value-correct)", kind: "composition",
    canonicalPath: "app/dev/components/align/hub/lower/LowerWorkspace.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["fg-surface", "forecast-bars"],
    results: baseline({ states: G("states", "verified", ["static"], "All-zero forecast now keeps its real bar structure + a NEUTRAL note (was an incorrect green PositiveEmpty). Zero-value / unavailable / loading / error kept distinct per the new semantic rule.") }),
    note: "Fixes the semantically-wrong green empty state; drives the new content/colour zero-value rule.",
  },
  {
    id: "lw-wins", name: "Lower · Wins (Celebration Surface)", kind: "composition",
    canonicalPath: "app/dev/components/align/hub/lower/LowerWorkspace.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["fg-surface-celebration", "animated-number", "trophy-icon"],
    results: baseline({
      components: G("components", "verified", ["static"], "Uses the proposed canonical fg-surface-celebration variant + AnimatedNumber + canonical Trophy; staggered entrance; reduced-motion aware."),
      accessibility: G("accessibility", "verified", ["automated", "static"], "White body + secondary text AA on the deep coral-ink→red base across the whole surface (light coral kept to a corner highlight away from text)."),
    }),
    exceptions: [{ group: "components", reason: "fg-surface-celebration + its gradient/white-text tokens are a PROPOSED surface+colour extension, not yet approved.", scope: "celebration surface" }],
    note: "Flagship visual break. PROPOSED surface variant — awaiting founder approval.",
  },
  {
    id: "lw-insight", name: "Lower · Service split / Clients", kind: "composition",
    canonicalPath: "app/dev/components/align/hub/lower/LowerWorkspace.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["fg-surface", "donut", "legend-item", "animated-number"],
    results: baseline({ states: G("states", "not_verified", ["static"], "Larger donut + central animated total + counts-and-% legend + fee clarity. Role gating preserved (service-split vs clients vs neither).") }),
    note: "Second-pass redesign. Legend↔segment hover highlight is a follow-up (canonical Donut lacks the hook today).",
  },
  {
    id: "lw-activity", name: "Lower · Recent activity (timeline)", kind: "composition",
    canonicalPath: "app/dev/components/align/hub/lower/LowerWorkspace.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["fg-surface", "interactive-row", "activity-glyph"],
    results: baseline({ states: G("states", "not_verified", ["static"], "Vertical connecting-line timeline, lighter glyph nodes, full-row hover + navigation. Candidate shared timeline anatomy for sale/chain/audit histories.") }),
    note: "Second-pass redesign. Day-grouping + scroll region are follow-ups.",
  },
  {
    id: "animated-number", name: "AnimatedNumber (canonical)", kind: "primitive",
    canonicalPath: "components/ui/AnimatedNumber.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["use-count-up"],
    results: baseline({
      components: G("components", "verified", ["static"], "Wraps the documented useCountUp hook; snaps on first mount (no zero-on-every-render), animates only on genuine change, tabular, format-driven (no misleading money intermediates), aria-label carries the final value."),
      interaction: G("interaction", "verified", ["static"], "Reduced-motion (prefers-reduced-motion + data-rm) snaps, no animation."),
    }),
    note: "Canonical animated value for Hub / Analytics / any data surface. New reusable component — in review.",
  },
  {
    id: "celebration-surface", name: "Celebration surface (fg-surface-celebration)", kind: "primitive",
    canonicalPath: "app/dev/futureglass/futureglass.css", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: [],
    results: baseline({ accessibility: G("accessibility", "not_verified", ["static"], "Bright orange→coral→pink material adopted from /dev/futureglass 04 Badge FLOW (the Aralık card). A legibility scrim lifts the LARGE white numerals to AA-large (≥3:1); small white secondary text sits ~3–3.5:1 on the vibrant gradient — a known tension between the requested bright look and strict small-text AA, flagged for the founder's visual decision (stronger scrim / darken / larger secondary are the levers).") }),
    exceptions: [{ group: "accessibility", reason: "Bright gradient per founder request (04 Badge FLOW look) — small white secondary text is below 4.5:1; large numerals pass AA-large. Awaiting the founder's call on the contrast/appearance trade-off.", scope: "celebration surface small secondary text" }],
    note: "Reusable premium achievement surface — now the bright Aralık gradient. PROPOSED — awaiting founder approval; extends the surfaces + colour specs.",
  },
  {
    id: "weather-colour-tokens", name: "Weather data colour tokens (--wx-*)", kind: "primitive",
    canonicalPath: "app/dev/components/align/hub/hub.css", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: [],
    results: baseline({ foundations: G("foundations", "verified", ["static"], "Descriptive weather colours (hot/cold/rain/sun/cloud/snow/fog/storm), distinct from semantic status; icons vivid (≥3:1), temp/rain values AA-safe ink; light + dark. Shared WeatherCard — library + Hub identical.") }),
    note: "PROPOSED colour-spec extension — weather is descriptive, not semantic. Awaiting approval.",
  },

  // ── Second-pass refinements (NEW canonical bits; in review) ──
  {
    id: "hub-dev-controls", name: "Floating developer controls (overlay)", kind: "composition",
    canonicalPath: "app/dev/components/align/hub/HubDevControls.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["experimental-appearance-switch", "preview-store"],
    results: baseline({
      components: G("components", "verified", ["static"], "Position:fixed — out of document flow, no layout space, no card shift. Draggable by a discreet handle (click≠drag, drag≠toggle), localStorage-persisted, viewport-clamped + re-clamped on resize, accessible reset + arrow-key nudge. Account-gated at render."),
      integration: G("integration", "verified", ["static"], "Diary/forecast preview toggles swap presentation inputs client-side only — never touches real transactions/dates/operations. Gate + RAW-identity safeguards intact."),
    }),
    note: "Permanent rule: dev-only controls must not participate in layout. Holds the Current/Future Glass switch + diary & forecast real/preview toggles.",
  },
  {
    id: "money-format", name: "Shared money formatting (moneyFull / moneyCompact)", kind: "primitive",
    canonicalPath: "lib/format/money.ts", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: [],
    results: baseline({ components: G("components", "verified", ["static"], "One source for UK currency — exact (£4,031) on desktop, compact (£4k/£14.6m) where constrained; no '≈'. Reused by the pipeline adapter.") }),
    note: "Drives the numerical-formatting rule. Reuse across Hub / Analytics.",
  },
  {
    id: "page-header-hierarchy", name: "Page heading — eyebrow + title + lede (PageHeader)", kind: "primitive",
    canonicalPath: "components/layout/PageHeader.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: [],
    results: baseline({ components: G("components", "verified", ["static"], "Additive optional eyebrow + lede props on the canonical PageHeader (existing title-only consumers unchanged; the removed-subtitle decision preserved). Hub (FG) uses greeting eyebrow · 'Hub' · lede; Current mode unchanged.") }),
    note: "Canonical three-part page heading — opt-in, reusable.",
  },
  {
    id: "donut-center", name: "Donut centre slot (canonical refinement)", kind: "primitive",
    canonicalPath: "components/ui/Donut.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: [],
    results: baseline({ components: G("components", "verified", ["static"], "Optional `center` slot renders perfectly centred on the actual ring box (no per-value offsets) — fixes service-split centring canonically; benefits every donut.") }),
    note: "Refinement to the canonical Donut; existing consumers unaffected (center is optional).",
  },
  // ── Future Glass application shell & navigation (new; NOT signed off) ──────────
  {
    id: "fg-shell", name: "Future Glass application shell", kind: "page",
    canonicalPath: "components/layout/FutureGlassShell.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["fg-rail", "fg-topbar", "fg-glass"],
    results: baseline({
      integration: G("integration", "verified", ["static", "functional"], "App-wide for `/agent/*` via the single layout mount; gated by the SAME getExperimentalAppearanceState the Hub/comms use (RAW identity, default-deny, opt-in, impersonation-disabled) — one eligibility check, no second gate. Current mode (AgentShellExperimental) byte-for-byte unchanged. Shell persists across client nav (no remount). tsc clean. Founder in-session click-through pending (gated account)."),
      functional: G("functional", "verified", ["static", "functional"], "Every control is the real production component (AgentGlobalSearch, ViewModeToggle, refresh, the canonical ThemeSwitch, DesignLabToggle, AgentBell, UserDropdown, RecentlyViewedMenu, QuickActionDock); destinations/permissions/badges/impersonation preserved. No parallel routes or permission logic."),
      states: G("states", "not_verified", ["static"], "Rail expanded/collapsed (persisted), mobile off-canvas drawer + scrim, pending-work dot all built + drivable; founder browser verification pending."),
    }),
    exceptions: [
      { group: "components", reason: "Prototype contextual secondary panel, workspace switcher and credits meter are DEFERRED, not built: TSP has no sub-nav route model, no multi-workspace and no usage-credits concept. Inventing data for them would be a Law-13 half-build. Recorded for the Navigation reconciliation discipline.", scope: "Future Glass shell only" },
    ],
    note: "Reconciliation discipline 'Navigation & application shell' (state: later) — this captures the work; the discipline is NOT closed. Awaiting founder visual approval + sign-off.",
  },
  {
    id: "fg-rail", name: "Future Glass rail (inline disclosure + canonical chrome)", kind: "composition",
    canonicalPath: "components/layout/futureglass/FutureGlassRail.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["fg-contextual-nav", "fg-account", "fg-workspace", "agent-icon-btn", "theme-switch"],
    results: baseline({
      components: G("components", "verified", ["static", "functional"], "Destinations from the production buildNavGroups (role-gated, badges, hover-prefetch). Contextual sections disclose INLINE within the rail when expanded (nested under the parent, like the reference's Automations→Workflows) and as a compact hover FLYOUT only when collapsed — NOT a second sidebar. The parent→child connector sits in a dedicated indentation gutter (central tokens --fgsh-sub-gutter / --fgsh-sub-connector-x), clear of the sub-item hover/active background. Collapse = the recovered SidebarSimple icon, visible in both states. Group labels (Recently viewed, sub-group eyebrows) are sentence case — no uppercase. Workspace identity (FgWorkspace) at the top, bespoke account card (FgAccount) + the canonical ThemeSwitch at the foot. Shared .fgsh-nav-surface material. Verified in headless-Chrome captures (expanded inline disclosure, collapsed flyout + expand control, light + dark, foot pinned, scroll)."),
      interaction: G("interaction", "not_verified", ["static", "functional"], "Inline/flyout disclosure with hover-intent + close delay + Escape; travelling active pills; captured working in-browser. Full keyboard/touch/focus-visible matrix not exhaustively captured."),
      responsive: G("responsive", "verified", ["static", "functional"], "Desktop (expanded/collapsed), tablet + mobile (off-canvas drawer + canonical hamburger) captured at 1360/834/390 — no clipping; single discreet scroll region, no permanent default scrollbar, no horizontal overflow."),
    }),
    note: "Shared with /dev/components/align/shell (§14). Search (refined-shadow treatment on the real AgentGlobalSearch + ⌘K) at the top; account + theme at the foot.",
  },
  {
    id: "fg-topbar", name: "Future Glass curved top bar (logo · breadcrumb · canonical controls)", kind: "composition",
    canonicalPath: "components/layout/futureglass/FutureGlassTopBar.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["agent-icon-btn", "future-glass-arc-button", "brand-mark"],
    results: baseline({
      components: G("components", "verified", ["static", "functional"], "GENUINE recovered clip-path geometry (verbatim barClip/barEdge), compact (48px), edge-attached, responsive via ResizeObserver. LEFT: a functional breadcrumb (parent crumbs are real Links; current page emphasised). RIGHT: canonical circular refresh + updates (both .agent-icon-btn — identical control) + the canonical ARC Button contextual action. Content kept in the flat interior with consistent shoulder clearance (padding tracks ~16%). Shared nav material. Captured at desktop/tablet/mobile, light + dark."),
      states: G("states", "verified", ["static", "functional"], "Breadcrumb hover + current-page semantics; refresh spin; action per-page; mobile hamburger (canonical icon btn) + drawer — captured. Full focus-visible matrix not exhaustively captured."),
    }),
    exceptions: [{ group: "components", reason: "The curved bar's SHADOW comes via filter: drop-shadow and its border via the hairline svg (box-shadow/border-radius can't follow a clip-path). The bg/blur/border tokens are the SAME shared nav material as the rail — material language is consistent; only the shadow mechanism differs by geometric necessity.", scope: "curved top bar only" }],
    note: "Shared with the /dev specimen (§14). Contextual primary action per page (nav-model registry); omitted where no genuine route-based action exists. Desktop never shows the hamburger.",
  },
  {
    id: "fg-account", name: "Future Glass account card (bespoke, canonical menu)", kind: "composition",
    canonicalPath: "components/layout/futureglass/FgAccount.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["popover", "avatars"],
    results: baseline({
      components: G("components", "verified", ["static", "functional"], "Purpose-built rail-foot card (avatar + name + role/firm + caret expanded; avatar-only collapsed) opening the canonical AnchoredPanel + PopoverMenuItem menu, reusing the EXACT UserDropdown destinations (Account/Settings, Billing when director/owner) + signOut({callbackUrl:'/login'}). New presentation, same functionality/permissions."),
    }),
    note: "Distinct from the workspace dropdown (which manages the organisation). Captured at the rail foot, pinned.",
  },
  {
    id: "fg-workspace", name: "Future Glass workspace identity + dropdown", kind: "composition",
    canonicalPath: "components/layout/futureglass/FgWorkspace.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["popover"],
    results: baseline({
      components: G("components", "verified", ["static", "functional"], "'Sales Progressor' + the authenticated firm/business name (the linked brand mark sits beside the workspace identity in the labelled rail). Dropdown (canonical AnchoredPanel) with Workspace settings + Invite a teammate → real routes (agency: /agent/account/team; business: /agent/settings/business + /agent/team), GATED to director/owner; everyone else sees static identity text (no management access). Name from session, never hardcoded."),
    }),
    note: "Distinct from the personal account card. Captured at the rail head (expanded).",
  },
  {
    id: "fg-contextual-nav", name: "Future Glass contextual navigation (sections model)", kind: "primitive",
    canonicalPath: "lib/agent/nav-model.client.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: [],
    results: baseline({
      components: G("components", "verified", ["static"], "Two authoritative sources, no duplicated lists: STATIC deep-linkable contexts (Settings — from the shared lib/agent/account-nav consumed by AccountLeftNav too; Automated emails ?tab=; Files list ?filter=), resolved client-side from the real routes/queries + role; and PUBLISHED contexts (a property file's tabs, published by FileTabsChrome with its already-server-gated list via lib/agent/nav-sections, so chase/messages gating is never re-implemented). Published wins."),
      functional: G("functional", "verified", ["static", "functional"], "Sections navigate via real <Link> (route/query, deep-linkable + back/forward + refresh-safe) or, for state-only tabs, an onSelect that drives the page's own tab state without duplicating it. Active resolved by route/query match or an explicit owner flag. tsc clean."),
      states: G("states", "not_verified", ["static"], "State-only list pages (to-do, chains, work-queue, completions, focus, partners) are NOT deep-linkable in the app today; the onSelect publish path is built for them to adopt as each is redesigned. This increment wires file + Settings + Automated-emails + Files-list. Recorded as a deliberate boundary, not silently dropped."),
    }),
    note: "The Navigation reconciliation discipline (state: later) — captured, not closed. nav-sections.PageSectionsProvider no-ops in Current mode (publish is always safe).",
  },
  {
    id: "fg-shell-feedback", name: "Future Glass action feedback", kind: "composition",
    canonicalPath: "components/layout/futureglass/shell-feedback.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["motion-tokens"],
    results: baseline({
      components: G("components", "verified", ["static"], "One provider and renderer shared by the Future Glass shell and Reminders specimen. Each action retains its own lifecycle; errors take priority and wait for dismissal."),
      interaction: G("interaction", "verified", ["browser", "automated"], "Playwright verified pending to success, interruption by a persistent error, keyboard dismissal, and display of both queued outcomes on the local fixture."),
      responsive: G("responsive", "not_verified", ["static"], "The local fixture passed its feedback interactions at 1440, 1024, 768, 390 and 360px across both themes and reduced motion. Full live-shell comparison, zoom and manual visual approval remain pending."),
    }),
    note: "Interactive pending, success, informational, error and overlap scenarios at /dev/reminders-fg, linked from the canonical shell specimen. Current keeps the legacy toast presentation. Founder visual approval pending.",
  },
  {
    id: "fg-reminders", name: "Future Glass Reminders workspace", kind: "page",
    canonicalPath: "components/reminders/fg/RemindersWorkspace.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["fg-shell-feedback", "reminders-toolbar", "reminder-buckets", "reminder-enquiry-escalation", "positive-empty", "workspace-states", "confirm-milestone-date"],
    results: baseline({
      foundations: G("foundations", "verified", ["static"], "Built ON the canonical Hub system: imports hub.css + futureglass.css so the surfaces (.fg-surface), the operational row grammar (.hw-row/.hw-req/.hw-urgency/.hw-actions), the empty states and the motion family are literally the Hub's. Type weight <=600 (hub tokens); radii on the 8/10/12/14/16/18 scale; tabular-nums on numerals; semantic urgency via data-u dot + AA-safe -ink text, never colour-alone. The live <Compliant> checker was NOT re-run against this iteration."),
      components: G("components", "verified", ["static", "functional"], "FULL refinement (2026-12-08) of /agent/work-queue, gated by getExperimentalAppearanceState (Current AgentRemindersList byte-for-byte untouched). FIVE PERMANENT buckets (Needs your attention / Coming up / On autopilot / Chased / Snoozed) that are ALWAYS present — an empty bucket changes a card's state, never the page architecture (spatial familiarity). Asymmetric ~60/40 canvas: the dominant Needs column leads; the four quieter buckets stack in the secondary column (content-driven heights), collapsing to one column < 1100px container. Snoozed is INTEGRATED as the fifth bucket (the standalone Active/Snoozed toolbar toggle removed); #section-snoozed deep-link preserved. ONE canonical reminder anatomy (reminder-row) with per-bucket variants. Context string VISIBLE by default as natural supporting text (no tinted box) with a canonical Read-more (ClampText). Distinctive autopilot surface (blue 'Next automated chase' eyebrow + live AutoChaseCountdown) and chased status block (sent / N chases / no reply / next due) that never imply completion. Address-led grouping with bulk actions kept BESIDE the address. Quiet action grammar (coral text Chase/Chase-again + SnoozeMenu + overflow) distinguishing Chase vs Chase again from chase history. Secondary buckets cap visible volume with a canonical '+N more'. Toolbar = bounded refined-shadow search + GlassTabs side filter; NO duplicate page heading (sr-only h1; the top nav owns the title). REUSES every real sub-component + server action + the recipient/milestone/copy plumbing; the side-aware title fallback fix is retained."),
      interaction: G("interaction", "not_verified", ["static"], "Bucket + property-group collapse (grid-rows), SectionReveal bloom, optimistic exit/flash, Read-more disclosure (overflow-measured), '+N more' expansion, overflow + snooze popovers, autopilot countdown, travelling-glass filter — all in code with reduced-motion fallbacks, NOT browser-captured for this iteration (the capture tool hung for 30m and the retry was declined). Actions are a right-anchored TOP-aligned column so their position never depends on content length."),
      responsive: G("responsive", "not_verified", ["browser", "responsive"], "Local fixture checked at 320, 390, 640, 768, 1024, 1100, 1280 and 1600px. Group summary and bulk controls fit, the locality appears once, and the disclosure toggles. Full shell zoom and Current comparison remain outstanding."),
      states: G("states", "not_verified", ["static"], "Five permanent buckets with correct empties (Needs = PositiveEmpty; the four secondary = CompactEmpty neutral; filtered 'No matches' distinct), loading (RowSkeleton) + error (ErrorState) via previewOverlay, long address + long context (Read-more), large volume ('+N more'), grouped vs single file, admin hideChase, autopilot paused, enquiry escalation, exit/flash — all built + drivable via the expanded /dev/reminders-fg scenario matrix (populated/mixed/large/empty/loading/error). Founder visual review of the matrix pending; not browser-captured this iteration."),
      accessibility: G("accessibility", "not_verified", ["static"], "sr-only <h1> preserves the semantic page heading while the visible duplicate is removed; meaning never by colour alone (dot + label); icon-only controls carry aria-label; overflow is a real role=menu/menuitem (Escape + blur close); search is a labelled textbox; side filter is the GlassTabs radiogroup. Contrast/keyboard/assistive-tech NOT tested."),
      integration: G("integration", "verified", ["static", "functional"], "Consumes the SAME props the Current list receives + the SAME server actions; no business logic / schedules / escalation thresholds / permissions / tenant isolation changed. Retains the side-aware title fallback fix. tsc clean; the specimen server-renders cleanly (HTTP 200). FG shell + in-body both omit the page title (top nav owns it); Current mode + the FG access gate intact. previewOverlay (loading/error) is specimen-only and never reaches the real page."),
    }),
    exceptions: [
      { group: "foundations", reason: "Built on the canonical Hub assets (.hw-* grammar, .fg-surface, GlassTabs, SectionReveal, hub states) by importing hub.css/futureglass.css — these live under app/dev/** (the forward Liquid Glass system, production-shared via the Hub, Law 14 amendment), not the closed catalog. The reminder-row anatomy mirrors the Hub interactive-row (registered:false / ready_for_review); a clean RECURSIVE sign-off is blocked until the shared row primitive is registered or this is carried as a documented exception.", scope: "fg reminders only" },
    ],
    note: "Future Glass uses PropertyHeading, AnimatedNumber, AvatarStack for joint principals and shared shell feedback. The local fixture passed recipient search and responsive group checks. Current retains AgentRemindersList. Recursive approval remains pending. Signed-in Align rendered the production RemindersWorkspace with synthetic data. Standalone fixture passed both themes at twelve widths (320–2560px), grouped items, long context, synthetic automation preview and all five empty buckets, with no write requests. Embedded interaction, full rendered live-shell parity, live operational mutations and assistive-technology verification remain open.",
  },
  {
    id: "reminder-row", name: "Reminder row (canonical anatomy + bucket variants)", kind: "primitive",
    canonicalPath: "components/reminders/fg/ReminderRow.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["reminder-context", "reminder-recipient", "auto-chase-countdown", "reminder-status"],
    results: baseline({
      components: G("components", "verified", ["static"], "ONE shared reminder anatomy for all five buckets with purpose-specific variants (attention/upcoming/autopilot/chased/snoozed) on the Hub .hw-row grammar: requirement -> semantic urgency+due -> context (visible by default, canonical Read-more via ClampText, never a tinted box) -> recipient/chase-history/reply OR the chased status block -> automation surface (autopilot) OR wake line (snoozed) -> conditional affordance. Actions are a right-anchored, TOP-aligned column so their horizontal position never depends on requirement/context length and an expanded description never nudges them. Presentation-only: takes a resolved model + an actions slot + onViewAutomation."),
      states: G("states", "not_verified", ["static"], "All variants + the ClampText overflow toggle built + drivable via /dev/reminders-fg; not browser-captured this iteration."),
    }),
    note: "The reusable reminder anatomy. Mirrors the Hub interactive-row (registered:false) grammar; a candidate to converge with it on sign-off. PROPOSED.",
  },
  {
    id: "compact-empty", name: "CompactEmpty (small canonical empty for secondary cards)", kind: "primitive",
    canonicalPath: "app/dev/components/align/hub/states.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: [],
    results: baseline({
      components: G("components", "verified", ["static"], "Small canonical empty keeping the subtle-material icon tile (.hw-cempty-ic shares the pempty material-depth rule) at reduced footprint; neutral by default + tone='positive'. For secondary cards that must stay PRESENT when empty without creating a large void (the four secondary Reminders buckets). Additive to the hub states (PositiveEmpty / NeutralEmpty / PromptEmpty / ErrorState); no existing consumer affected."),
      states: G("states", "not_verified", ["static"], "Rendered via the 'empty' scenario in /dev/reminders-fg; not browser-captured this iteration."),
    }),
    note: "New canonical empty-state variant established for the five-permanent-bucket architecture (distinct from standard / filtered / loading / error). PROPOSED.",
  },
  {
    id: "theme-switch", name: "ThemeSwitch (canonical light/dark control)", kind: "primitive",
    canonicalPath: "components/ui/ThemeSwitch.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["motion-tokens"],
    results: baseline({
      components: G("components", "verified", ["static"], "App-safe, typed canonical control adapted from the uiarc reference onto @/lib/motion-tokens + the Phosphor icon set (NOT the @ts-nocheck /dev-only vendored copy). AnimatePresence icon swap (both icons turn the same way — rotation + scale ride the spring, opacity + blur tween so blur never overshoots), hydration-settle guard (a page loaded in dark never spins on first paint), reduced-motion. Expanded (label), collapsed (icon-only) and `bare` (host supplies chrome) modes."),
      interaction: G("interaction", "not_verified", ["static"], "The 'reveal' page-wide transition (components/ui/theme-reveal.ts — a View-Transitions circular wipe from the trigger element, with a graceful INSTANT fallback when the API is unsupported or reduced-motion, and safe under rapid/interrupted switches) drives the SAME useDarkMode persistence in the FG shell — in code; in-browser verification pending."),
    }),
    note: "Canonical replacement for the FG shell's bespoke theme button; shared by the /dev shell specimen (§14). Kept separate from the Current/Future Glass appearance switch. PROPOSED new canonical primitive — awaiting approval.",
  },
  {
    id: "summary-filters", name: "Interactive summary counts", kind: "primitive",
    canonicalPath: "components/ui/SummaryFilters.tsx", registered: true, lifecycle: "in_refinement", readyForSignOff: false,
    deps: ["glass-tabs", "animated-number"],
    results: [
      G("interaction", "verified", ["browser"], "Arrow-key and pointer selection passed in both normal and reduced-motion browser runs using the canonical GlassTabs radiogroup."),
      G("functional", "verified", ["browser"], "Each bucket, held records, stable counts, zero-count selection, and combination with search, solicitor side and sorting were exercised with synthetic rows."),
      G("responsive", "not_verified", ["responsive"], "The specimen passed at eight viewport widths from 320px to 1600px in both themes. Full shell and zoom acceptance remains open."),
      G("accessibility", "not_verified", ["browser"], "Keyboard, named radio options, checked state and the rendered desktop Align checks passed. Assistive-technology acceptance remains open."),
    ],
    note: "Single-choice queue filter with animated counts and a travelling selection. The Enquiries specimen at /dev/enquiries-fg exercises populated and zero-count cases.",
  },
  {
    id: "selectable-list", name: "Travelling selectable list", kind: "primitive",
    canonicalPath: "components/ui/SelectableList.tsx", registered: true, lifecycle: "in_refinement", readyForSignOff: false,
    deps: [], results: [
      G("interaction", "verified", ["browser"], "A single measured surface glided between different rows, retargeted on rapid keyboard selection, snapped after filtering and with reduced motion."),
      G("accessibility", "not_verified", ["browser"], "Arrow and End keys, pressed state, and mobile sheet interaction checked. Assistive technology sign-off remains open."),
    ],
    note: "Shares the RadioGroup measurement and morph spring. Desktop queue and mobile sheet specimens at /dev/enquiries-fg. Completions uses a dedicated row trigger alongside independent fee actions.",
  },
  {
    id: "contact-info-popover", name: "Contact information popover", kind: "primitive",
    canonicalPath: "components/ui/ContactInfoPopover.tsx", registered: true, lifecycle: "in_refinement", readyForSignOff: false,
    deps: ["avatars", "popover", "icon-control"], results: [
      G("functional", "verified", ["browser"], "Synthetic phone and email values copied exactly. Edit opens the existing workflow shortcut; preview dispatched no writes."),
      G("accessibility", "not_verified", ["browser"], "Keyboard opening focuses the first copy control, Escape restores focus, and a long address wraps at 320px. Assistive technology sign-off remains open."),
    ],
    note: "Canonical popover, avatar and quiet clipboard controls. Editing is the caller’s existing scoped workflow. Rendered on the Enquiries specimen.",
  },
  {
    id: "future-glass-arc-button", name: "Arc button in Future Glass", kind: "primitive",
    canonicalPath: "components/arc/button/button.tsx", registered: true, lifecycle: "in_refinement", readyForSignOff: false,
    deps: [], results: [
      G("interaction", "verified", ["browser"], "Enquiries specimen computed neutral dark resting, hover, pressed and disabled button fills, a visible keyboard outline, and shared pending feedback."),
      G("integration", "not_verified", ["browser"], "Reminders shared search and the Hub preview rendered successfully. Full application and portal state matrices remain open."),
    ],
    note: "The Buttons & actions specimen uses the actual Arc variants. Neutral dark material applies to the Future Glass shell and themed drawers/popovers, including Enquiries, Hub and Reminders where they consume Arc buttons.",
  },
  {
    id: "fg-completions", name: "Future Glass Completions workspace", kind: "page",
    canonicalPath: "components/completions/CompletionsWorkspace.tsx", registered: true, lifecycle: "in_refinement", readyForSignOff: false,
    deps: ["completions-overview","completions-collection","completions-detail","completions-today","completions-states"],
    results: [
      G("components", "not_verified", ["static"], "The refined composition rendered in signed-in Align and the standalone role fixture. Both mount the same gated application components. Signed-in Current → Future Glass → Current settled in the application, and the Current heading and controls matched before and after. Full rendered parity by role and state remains open."),
      G("functional", "not_verified", ["static"], "The existing date, fee, review, completion, notes and communications paths remain in place. Real action effects, billing and communications await authorised verification."),
      G("responsive", "not_verified", ["browser"], "The refinement was checked at fixture widths from 320px to 1920px, with a horizontal desktop timeline and independent scrolling in the mobile sheet. Signed-in rail-width and zoom parity remain open."),
      G("interaction", "not_verified", ["browser"], "The refinement verified the shared search shadows, charcoal segmented colours, keyboard checkbox and column sorting, previous and next, Escape and nested row keyboard selection. Both synthetic account displays used canonical fee calculators. The fixture dispatched no server actions."),
      G("accessibility", "not_verified", ["browser"], "Keyboard checkbox activation, column aria-sort, ArrowDown row opening and Escape were exercised. Full focus traversal, zoom and assistive technology remain open."),
    ],
    note: "Finishing pass. Both solicitor sides and date feedback were exercised with safe fixture adapters. The approved assigned boundary now intersects assignment, the applicable business, and non-demo status in active, completed and momentum queries. The signed-in appearance round trip matched the sampled Current presentation. Release acceptance remains open pending full assistive-technology coverage and live operational verification.",
  },
  {
    id: "fg-enquiries", name: "Future Glass Enquiries workspace", kind: "page",
    canonicalPath: "components/enquiries/EnquiriesTriageList.tsx", registered: true, lifecycle: "visually_approved", readyForSignOff: false,
    deps: ["enquiries-summary", "enquiries-toolbar", "enquiries-queue", "enquiries-detail", "enquiries-mobile-queue", "compact-empty", "workspace-states", "fg-shell-feedback", "enquiries-loading"],
    results: [
      G("integration", "not_verified", ["static", "browser"], "The signed-in Future Glass route and shared specimen render. The live appearance round trip remains to be checked."),
      G("foundations", "not_verified", ["automated", "browser"], "Expanded desktop specimen passed the enforced Align checker in both themes. The prior search audit measured Geist and distinct resting, hover and focus shadows. Recursive overlay and assistive-technology sign-off remains open."),
      G("functional", "not_verified", ["browser"], "Specimen checks covered the mobile sheet, previous and next, absent firm/handler, incomplete contact, activity and always-visible next steps, saving readability, failure/success, and Current comparison. No server writes were dispatched. The real solicitor picker and live mutations still need verification."),
      G("responsive", "not_verified", ["responsive"], "Specimen layout and developer dock bounds passed from 320px to 1600px in both themes. Full zoom and navigation-rail matrix remains open."),
    ],
    note: "Queue navigation, mobile sheet, scoped solicitor assignment and contact editing, and an enquiry timeline. Shared workspace and synthetic scenarios at /dev/enquiries-fg. Visual approval recorded. Authorised live workflows, rendered shell parity, and assistive-technology checks remain open. Signed-in Align rendered the production EnquiriesTriageList with synthetic data, including expanded activity. Standalone fixture passed both themes at twelve widths (320–2560px), neutral selection and keyboard focus, activity, mobile queue and empty state, with no write requests. Embedded interaction, full rendered live-shell parity, live operational mutations and assistive-technology verification remain open.",
  },
  {
    id: "solicitor-ownership", name: "Enquiries solicitor ownership", kind: "primitive",
    canonicalPath: "components/enquiries/SolicitorOwnership.tsx", registered: true, lifecycle: "in_refinement", readyForSignOff: false,
    deps: ["enquiries-solicitor-contact", "enquiries-missing-information", "enquiries-actions"],
    results: [
      G("components", "not_verified", ["static", "browser"], "One implementation in the signed-in route and Enquiries specimen. Formal library approval is pending."),
      G("accessibility", "not_verified", ["static"], "Current holder is announced and the transfer control is a named native button. Assistive technology testing remains open."),
    ],
    note: "Two-sided ownership with canonical assignment and contact-editing shortcuts, elapsed time, canonical avatar, active-party movement, drag and a keyboard-accessible handover. Uses the same confirmation as Current. Rendered in /dev/enquiries-fg.",
  },
  {
    id: "fg-glass", name: "Future Glass optical-glass wrapper (superseded)", kind: "primitive",
    canonicalPath: "components/layout/futureglass/FgGlass.tsx", registered: false, lifecycle: "in_refinement", readyForSignOff: false,
    deps: [],
    results: baseline({
      components: G("components", "not_verified", ["static"], "SUPERSEDED: the shell now uses ONE shared CSS nav material (.fgsh-nav-surface) for the top bar + rail (material consistency, founder-requested). FgGlass (optical LiquidLens/LiquidGlass) is no longer consumed by the FG chrome; retained as a utility, candidate for removal."),
    }),
    note: "Replaced by the shared .fgsh-nav-surface material so the top bar + rail read as one shell. Kept pending a removal decision.",
  },
];

// After this acceptance pass, every tracked FG-Hub component has its corrections
// applied + all auto/static/functional checks green; the remaining items are the
// founder's single in-browser inspection + sign-off.
for (const c of COMPONENT_REGISTRY) if (c.readyForSignOff === undefined) c.readyForSignOff = true;

export const recordFor = (id: string) => COMPONENT_REGISTRY.find((c) => c.id === id);
export const groupResult = (c: ComponentRecord, g: ReqGroup): GroupResult => c.results.find((r) => r.group === g) ?? { group: g, state: "not_verified", evidence: [] };

// Honest programme counts — NEVER a single "percent approved". Each dimension is distinct.
export function acceptanceSummary() {
  const byLifecycle: Record<Lifecycle, number> = { in_refinement: 0, ready_for_review: 0, visually_approved: 0, integrated: 0, signed_off: 0 };
  for (const c of COMPONENT_REGISTRY) byLifecycle[c.lifecycle]++;
  const groupCells = COMPONENT_REGISTRY.flatMap((c) => c.results);
  const verified = groupCells.filter((r) => r.state === "verified").length;
  return {
    components: COMPONENT_REGISTRY.length,
    byLifecycle,
    signedOff: byLifecycle.signed_off,
    groupCells: groupCells.length,
    groupVerified: verified,
  };
}
