// coverage-data.ts — the Application coverage inventory: the 15 principal nav
// destinations (+ nested + shared elements), each with a register of its GENUINE
// components/compositions/states, discovered from the real repository
// (components/layout/AgentShell buildNavGroups for the nav icons; each page.tsx +
// its imports for the register). Coverage is computed from ACTUAL entries + saved
// statuses — never invented. Registers grow as we review each page.

export type EntryKind = "card" | "composition" | "control" | "specialist" | "drawer" | "state" | "conditional" | "shared";
export type RegisterEntry = { id: string; label: string; kind: EntryKind; shared?: boolean; libRef?: string };
export type CoveragePage = { id: string; name: string; route: string; icon: string; nested?: { name: string; route: string }[]; register: RegisterEntry[]; workspace?: { label: string; href: string } };

export type EntryStatus = "not_reviewed" | "refine" | "approved" | "reuse" | "excepted";
export const DONE_STATUSES: EntryStatus[] = ["approved", "reuse", "excepted"];

const e = (label: string, kind: EntryKind, extra?: Partial<RegisterEntry>): RegisterEntry => ({ id: label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), label, kind, ...extra });

export const SHARED_ELEMENTS: { id: string; label: string; icon: string }[] = [
  { id: "nav-rail", label: "Navigation rail (AgentNavRail)", icon: "SidebarSimple" },
  { id: "top-bar", label: "Contextual top bar / PageHeader", icon: "Minus" },
  { id: "global-search", label: "Global search (AgentGlobalSearch)", icon: "MagnifyingGlass" },
  { id: "notifications", label: "Notifications (AgentBell)", icon: "Bell" },
  { id: "fab", label: "Quick action dock + New sale CTA", icon: "Plus" },
  { id: "toasts", label: "Toasts (AgentToaster)", icon: "ChatCircle" },
  { id: "app-bg", label: "App background (AppBackground)", icon: "Image" },
];

export const PAGES: CoveragePage[] = [
  { id: "hub", name: "Hub", route: "/agent/hub", icon: "Gauge",
    workspace: { label: "Future Glass operational workspace — 3-column (attention · diary · weather), live on /agent/hub in Future Glass mode (your account, gated) · dev harness", href: "/dev/components/align/hub/operational-workspace" }, register: [
    e("Combined attention card (reminders/surveys/enquiries)", "composition", { id: "combined-attention-card", libRef: "combined-attention-card" }),
    e("Today's diary (refined, date-led)", "composition", { id: "todays-diary-card", libRef: "todays-diary-card" }),
    e("Calendar date tile (reusable, folded-corner)", "control", { id: "calendar-date-tile" }),
    e("Current weather card", "card", { id: "weather-current" }),
    e("Coming days forecast card", "card", { id: "weather-forecast" }),
    e("Operational workspace composition (3-column)", "composition", { id: "operational-workspace", libRef: "operational-workspace" }),
    e("Lower workspace — Pipeline band (7-stage + health vitals) [FG redesign]", "composition", { id: "lw-pipeline" }),
    e("Lower workspace — Exchange forecast [FG redesign]", "card", { id: "lw-forecast" }),
    e("Lower workspace — Wins this month [FG redesign]", "card", { id: "lw-wins" }),
    e("Lower workspace — Service split / Clients (role-conditional) [FG redesign]", "card", { id: "lw-insight" }),
    e("Lower workspace — Recent activity [FG redesign]", "card", { id: "lw-activity" }),
    e("PipelineAtAGlance", "card"), e("WinsCard", "card"),
    e("HubListCard", "card"), e("ExchangeOverdueCard", "card"), e("NeedsFilingCard", "card"),
    e("Hub charts (MomentumRing / ForecastHeatBand / ServiceSplitDonut)", "composition"),
    e("HubEmptyState", "state"), e("FirstSaleHero (first run)", "state"), e("SectionSkeleton (loading)", "state", { shared: true }),
  ] },
  { id: "focus", name: "Focus", route: "/agent/focus", icon: "Target", register: [
    e("FocusClientComms", "composition"), e("FocusRightRail", "composition"), e("Internal-staff gate (notFound)", "conditional"),
  ] },
  { id: "reminders", name: "Reminders", route: "/agent/work-queue", icon: "Tray", register: [
    e("AgentRemindersList", "specialist"), e("RemindersEmptyState", "state"), e("Loading skeleton", "state", { shared: true }),
  ] },
  { id: "enquiries", name: "Enquiries", route: "/agent/enquiries", icon: "ChatCircleDots", register: [
    e("EnquiriesTriageList", "specialist"), e("EnquiriesEmptyState", "state"),
  ] },
  { id: "completions", name: "Completions", route: "/agent/completions", icon: "CalendarCheck", register: [
    e("CompletionsGroupList", "composition"), e("CompletionsMomentum", "card"), e("CompletionsTimeline", "composition"),
    e("CompletingTodayCard", "card"), e("CompletedSection", "composition"), e("CompletionsReviewTray", "specialist"),
    e("EmptyStateLayout", "state", { shared: true }),
  ] },
  { id: "todo", name: "To-Do", route: "/agent/to-do", icon: "CheckSquare", register: [
    e("AgentTodoList", "specialist"), e("ReviewsSection", "composition"), e("TodoEmptyState", "state"),
  ] },
  { id: "updates", name: "Updates", route: "/agent/comms", icon: "BellSimple", register: [
    e("CommsActivityFeed", "specialist"), e("CommsEmptyState", "state"), e("ExperimentalAppearanceSwitch", "control"),
  ] },
  { id: "auto-emails", name: "Auto emails", route: "/agent/automated-emails", icon: "Envelope", register: [
    e("AutomationActivityPanel", "card"), e("NeedsAttentionPanel", "card"), e("AutomationCoveragePanel", "card"), e("SendingTodayPanel", "card"),
    e("OutboxView / FilesView / BySaleView (tabs)", "composition"), e("EmailHealthView", "composition"),
    e("EmailDetailDrawer", "drawer"), e("AutoEmailsEmptyState", "state"), e("GlassTabs / Pill / MultiSelectDropdown", "control", { shared: true }),
  ] },
  { id: "my-files", name: "My Files", route: "/agent/transactions", icon: "FolderOpen",
    nested: [{ name: "Property file", route: "/agent/transactions/[id]" }], register: [
    e("FilesWorkspace", "composition"), e("TransactionListWithSearch", "specialist"), e("FilesStatStrip", "card"),
    e("PipelineBoard", "specialist"), e("ForecastView", "composition"), e("MapView", "specialist"), e("FilterMenu / ViewSelect", "control"),
    e("ActiveFilterBanner", "conditional"), e("AllFilesEmptyState", "state"),
    e("Property file — PropertyHero", "card"), e("Property file — FileTabsChrome", "composition"), e("Property file — MilestoneTimelineStrip", "specialist"),
    e("Property file — OverviewPanel", "composition"), e("Property file — StepsPanel / ActivityPanel", "composition"), e("Property file — ChainStepsRail", "specialist"),
    e("Property file — DocumentsPanel", "composition"), e("Property file — EmailSettingsDrawer", "drawer"), e("Property file — ClaimedToast", "state"),
    e("Property file — FilePageSkeleton", "state"), e("Property file — banners (OnHold / Relist / ReviseExchange / ExchangeDayReady)", "conditional"),
  ] },
  { id: "chains", name: "Chains", route: "/agent/chains", icon: "LinkSimple", register: [
    e("ChainsWorkspace", "composition"), e("ChainsEmptyState", "state"),
  ] },
  { id: "analytics", name: "Analytics", route: "/agent/analytics", icon: "ChartBar", register: [
    e("AnalyticsClientShell", "composition"), e("AnalyticsFilterClient", "control"), e("AnalyticsNotifCta", "card"), e("AnalyticsEmptyState", "state"),
  ] },
  { id: "new-sale", name: "New sale", route: "/agent/transactions/new", icon: "Plus", register: [
    e("NewSaleFlow (wizard)", "composition"), e("HeroCard / SaleHeroEditable", "card"), e("ResearchPanel", "composition"), e("EarningsBuilder", "specialist"),
    e("ProgressorPicker", "control"), e("ChainBuildMap", "specialist"), e("DraftPanel", "card"),
    e("ChangeFileModal / NavAwayModal / DuplicateAddressModal", "drawer"), e("AddNodeDrawer", "drawer"),
    e("RequiredPrompt / InlineAlert (validation)", "state"), e("SubmissionOverlay", "state"),
  ] },
  { id: "admin", name: "Admin", route: "/command/overview", icon: "GearSix", register: [
    e("Command Centre (separate dark palette — exception)", "conditional"), e("AutoRefresh / WhatChanged / Sparkline", "composition"), e("BizStat tiles", "card"), e("ManagedByTag", "control"),
  ] },
  { id: "partners", name: "Partners", route: "/agent/partners", icon: "Buildings", register: [
    e("PartnersDirectory", "composition"), e("RecommendedSolicitorsSettings", "card"), e("PreferredBrokerSettings", "card"), e("PartnersEmptyState", "state"),
  ] },
  { id: "network", name: "Progressor Network", route: "/agent/progressor-network", icon: "ShareNetwork", register: [
    e("ProgressorNetwork", "composition"), e("Founder gate (notFound)", "conditional"),
  ] },
];

export const COVERAGE_VERSION = "2026-12-07";
