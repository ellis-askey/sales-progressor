// Active discovery only. Historical approvals remain in the Align records.
import { appointmentEntries } from "./appointments/registry";
export type CanonicalComponent = {
  source: string;
  exportName: string;
  /** Existing registered variants. Current revision approval is read from the evidence ledger. */
  variants: readonly string[];
  states: readonly string[];
  ruleIds: readonly string[];
  dependencies: readonly string[];
  applicability: "future-glass" | "shared";
  replacementGuidance: string;
  gallery: boolean;
  composition?: { page: string; consumer: string; renderedIn: string; fixture: { source: string; exportName: string } };
};

export const CANONICAL_INDEX: Readonly<Record<string, CanonicalComponent>> = {
  "client-care-introduction-notes": {
    source: "components/transaction/IntroCallNotes.tsx", exportName: "IntroCallNotes",
    variants: ["seller", "buyer"], states: ["empty", "populated", "saving", "saved", "unsaved"],
    ruleIds: ["contract.components", "contract.interaction"], dependencies: ["shared-resizable-textarea"],
    applicability: "shared", gallery: true,
    replacementGuidance: "Keep notes bound to one introduction. Flush on blur and preserve rejected edits.",
    composition: {
      page: "client-care", consumer: "components/transaction/IntroCallDrawer.tsx", renderedIn: "components/transaction/IntroCallDrawer.tsx",
      fixture: { source: "app/dev/canonical/IntroCallNotesSpecimen.tsx", exportName: "IntroCallNotesSpecimen" },
    },
  },
  "account-sending-address": {
    source:"components/verified-emails/AddressCard.tsx", exportName:"AddressCard",
    variants:["Personal sending address"], states:["verified","test held","removed"],
    ruleIds:["contract.components","contract.interaction"], dependencies:["shared-action-buttons"],
    applicability:"shared", gallery:true,
    replacementGuidance:"Keep the test result beside its address. Provider acceptance does not confirm receipt.",
    composition: {
      page:"/agent/account/connections", consumer:"components/verified-emails/SendingAddressesSection.tsx",
      renderedIn:"app/(account)/agent/account/connections/page.tsx",
      fixture:{source:"app/dev/canonical/SendingAddressSpecimen.tsx",exportName:"SendingAddressSpecimen"},
    },
  },
  "mcp-connection-review": {
    source: "lib/mcp/http/approval-shell.ts", exportName: "connectionReviewPage",
    variants: ["Read only", "Read and write", "Optional personal, business and support permissions"], states: ["pending", "staging", "production", "unchecked", "selected"],
    ruleIds: ["contract.components", "contract.interaction"], dependencies: [],
    applicability: "shared", gallery: true,
    replacementGuidance: "Use the server-rendered approval shell for MCP connections. Only the authorisation route supplies a form.",
    composition: {
      page: "mcp", consumer: "app/api/mcp/oauth/authorize/route.ts", renderedIn: "app/api/mcp/oauth/authorize/route.ts",
      fixture: { source: "app/dev/canonical/McpConsentSpecimen.tsx", exportName: "McpConsentSpecimen" },
    },
  },
  ...appointmentEntries,
  "collection-choice-menu": {"source":"components/ui/CollectionMenus.tsx","exportName":"CollectionChoiceMenu","variants":["Sort options","Collections"],"states":["closed","open","selected","disabled"],"ruleIds":["contract.components","contract.interaction"],"dependencies":["shared-popover"],"applicability":"future-glass","replacementGuidance":"Reuse the shared choice panel with the appropriate existing trigger.","gallery":false},
  "collection-menu-trigger": {"source": "components/ui/CollectionMenus.tsx", "exportName": "CollectionMenuTrigger", "variants": ["Sort", "Filter"], "states": ["closed", "open", "active", "selected count", "focus", "reduced motion"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["shared-action-buttons", "shared-count-badge"], "applicability": "future-glass", "replacementGuidance": "Use the shared ghost trigger through CollectionSortMenu or CollectionFilterMenu.", "gallery": false},
  "analytics-metrics": {"source": "components/analytics/FutureGlassAnalytics.tsx", "exportName": "AnalyticsMetrics", "variants": ["Future Glass Analytics"], "states": ["populated", "zero", "unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["shared-animated-number"], "applicability": "future-glass", "replacementGuidance": "Reuse AnalyticsMetrics in Future Glass Analytics.", "gallery": true},
  "analytics-comparison": {"source": "components/analytics/FutureGlassAnalytics.tsx", "exportName": "AnalyticsComparison", "variants": ["Future Glass Analytics"], "states": ["mixed counts", "all zero"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse AnalyticsComparison in Future Glass Analytics.", "gallery": true},
  "client-care-workspace": {
    source:"components/focus/client-care/ClientCare.tsx", exportName:"Workspace",
    variants:["Queue and selected client","Immersive","Compact"],
    states:["populated","empty","loading","unavailable","no matches","missing details","joint clients","paused","postponed","attempted","failed delivery","save failure"],
    ruleIds:["contract.components","contract.interaction"],dependencies:["enquiry-contact","shared-popover","diary-positive-empty","shared-action-buttons"],
    applicability:"future-glass",replacementGuidance:"Use Workspace with a scoped book or isolated sample sides. WorkingDate restricts dates the native field cannot disable.",gallery:true,
    composition:{page:"/agent/focus",consumer:"app/agent/focus/page.tsx",renderedIn:"app/agent/focus/page.tsx",fixture:{source:"app/dev/canonical/ClientCareSpecimen.tsx",exportName:"ClientCareSpecimen"}}
  },
  "analytics-activity": {"source": "components/analytics/FutureGlassAnalytics.tsx", "exportName": "AnalyticsActivity", "variants": ["Future Glass Analytics"], "states": ["populated", "zero activity"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse AnalyticsActivity in Future Glass Analytics.", "gallery": true, "composition": {"page": "/agent/analytics", "consumer": "app/agent/analytics/page.tsx", "renderedIn": "components/agent/AnalyticsClientShell.tsx", "fixture": {"source": "app/dev/canonical/AnalyticsCardSpecimens.tsx", "exportName": "AnalyticsActivitySpecimen"}}},
  "analytics-solicitors": {"source": "components/analytics/FutureGlassAnalytics.tsx", "exportName": "AnalyticsSolicitors", "variants": ["Future Glass Analytics"], "states": ["multiple firms", "small sample", "empty", "expanded"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse AnalyticsSolicitors in Future Glass Analytics.", "gallery": true, "composition": {"page": "/agent/analytics", "consumer": "app/agent/analytics/page.tsx", "renderedIn": "components/agent/AnalyticsClientShell.tsx", "fixture": {"source": "app/dev/canonical/AnalyticsCardSpecimens.tsx", "exportName": "AnalyticsSolicitorsSpecimen"}}},
  "analytics-missing-fees": {"source": "components/analytics/MissingFeesList.tsx", "exportName": "MissingFeesList", "variants": ["Future Glass Analytics"], "states": ["editable", "read only", "many files", "empty", "save failure"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["shared-popover"], "applicability": "future-glass", "replacementGuidance": "Reuse MissingFeesList in Future Glass Analytics.", "gallery": true, "composition": {"page": "/agent/analytics", "consumer": "app/agent/analytics/page.tsx", "renderedIn": "components/agent/AnalyticsClientShell.tsx", "fixture": {"source": "app/dev/canonical/AnalyticsCardSpecimens.tsx", "exportName": "AnalyticsMissingFeesSpecimen"}}},
  "analytics-risk": {"source": "components/analytics/FutureGlassAnalytics.tsx", "exportName": "AnalyticsRisk", "variants": ["Future Glass Analytics"], "states": ["populated", "all clear", "unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse AnalyticsRisk in Future Glass Analytics.", "gallery": true, "composition": {"page": "/agent/analytics", "consumer": "app/agent/analytics/page.tsx", "renderedIn": "components/agent/AnalyticsClientShell.tsx", "fixture": {"source": "app/dev/canonical/AnalyticsCardSpecimens.tsx", "exportName": "AnalyticsRiskSpecimen"}}},
  "chain-collection-tabs": {"source": "components/chain/ChainsWorkspace.tsx", "exportName": "ChainCollectionTabs", "variants": ["Future Glass Chains"], "states": ["chains", "check-ins", "push to exchange", "needs setup", "no chain", "counts"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse ChainCollectionTabs for the Chains context.", "gallery": false},
  "chain-filter-popover": {"source": "components/chain/ChainsWorkspace.tsx", "exportName": "ChainFilterPopover", "variants": ["Future Glass Chains"], "states": ["sort", "invitation filter", "completeness", "setup sort"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["files-filter-menu"], "applicability": "future-glass", "replacementGuidance": "Reuse ChainFilterPopover for the Chains context.", "gallery": false},
  "chain-structure": {"source": "components/chain/FutureGlassChains.tsx", "exportName": "ChainStructure", "variants": ["Future Glass Chains"], "states": ["collapsed", "expanded", "branched", "boundary confirmed", "missing links"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse ChainStructure for the Chains context.", "gallery": false},
  "chain-check-in-progress": {"source": "components/chain/CheckInsList.tsx", "exportName": "CheckInProgress", "variants": ["Future Glass Chains"], "states": ["collapsed", "unconfirmed", "partial", "ready"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse CheckInProgress for the Chains context.", "gallery": true},
  "shared-future-glass-switch": {"source":"components/futureglass/liquid-glass/controls/Switch.tsx","exportName":"Switch","variants":["Labelled","Exchange readiness"],"states":["on","off","disabled on","disabled off"],"ruleIds":["contract.components","contract.interaction"],"dependencies":[],"applicability":"future-glass","replacementGuidance":"Use the shared switch for immediate readiness changes.","gallery":true},
  "chain-exchange-checklist": {"source": "components/chain/ExchangeChecklist.tsx", "exportName": "ExchangeChecklist", "variants": ["Future Glass Chains"], "states": ["waiting on a link", "ready", "toggle individual readiness"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["shared-future-glass-switch"], "applicability": "future-glass", "replacementGuidance": "Reuse ExchangeChecklist for the Chains context.", "gallery": true},
  "chains-card-summary": {"source": "components/chain/FutureGlassChains.tsx", "exportName": "ChainPortfolioSummary", "variants": ["Future Glass Chains"], "states": ["populated", "invitation filter selected", "empty", "loading", "unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["shared-animated-number"], "applicability": "future-glass", "replacementGuidance": "Reuse ChainPortfolioSummary for the Chains context.", "gallery": true, "composition": {"page": "/agent/chains", "consumer": "app/agent/chains/page.tsx", "renderedIn": "components/chain/ChainsWorkspace.tsx", "fixture": {"source": "app/dev/canonical/ChainsCardSpecimens.tsx", "exportName": "ChainSummaryCardSpecimen"}}},
  "chains-card-portfolio": {"source": "components/chain/FutureGlassChains.tsx", "exportName": "ChainPortfolioCard", "variants": ["Future Glass Chains"], "states": ["branched", "boundary confirmed", "invitation problems", "missing property", "compact", "empty", "loading", "unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["chain-structure"], "applicability": "future-glass", "replacementGuidance": "Reuse ChainPortfolioCard for the Chains context.", "gallery": true, "composition": {"page": "/agent/chains", "consumer": "app/agent/chains/page.tsx", "renderedIn": "components/chain/ChainsWorkspace.tsx", "fixture": {"source": "app/dev/canonical/ChainsCardSpecimens.tsx", "exportName": "ChainPortfolioCardSpecimen"}}},
  "chains-card-check-ins": {"source": "components/chain/CheckInsList.tsx", "exportName": "CheckInsList", "variants": ["Future Glass Chains"], "states": ["unclaimed", "claimed with history", "partial", "ready", "multiple properties", "log update", "empty", "loading", "unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["chain-check-in-progress"], "applicability": "future-glass", "replacementGuidance": "Reuse CheckInsList for the Chains context.", "gallery": true, "composition": {"page": "/agent/chains", "consumer": "app/agent/chains/page.tsx", "renderedIn": "components/chain/ChainsWorkspace.tsx", "fixture": {"source": "app/dev/canonical/ChainsCardSpecimens.tsx", "exportName": "ChainCheckInsCardSpecimen"}}},
  "chains-card-push": {"source": "components/chain/ExchangePushList.tsx", "exportName": "ExchangePushList", "variants": ["Future Glass Chains"], "states": ["waiting on a link", "ready to book", "expanded", "collapsed", "multiple sales", "empty", "loading", "unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["chain-exchange-checklist"], "applicability": "future-glass", "replacementGuidance": "Reuse ExchangePushList for the Chains context.", "gallery": true, "composition": {"page": "/agent/chains", "consumer": "app/agent/chains/page.tsx", "renderedIn": "components/chain/ChainsWorkspace.tsx", "fixture": {"source": "app/dev/canonical/ChainsCardSpecimens.tsx", "exportName": "ChainPushCardSpecimen"}}},
  "chains-card-setup": {"source": "components/chain/FutureGlassChains.tsx", "exportName": "ChainSetupRow", "variants": ["Future Glass Chains"], "states": ["standard", "onward plans unknown", "chain-free candidate", "related sale pending", "resurfaced", "on hold", "saving", "empty", "loading", "unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse ChainSetupRow for the Chains context.", "gallery": true, "composition": {"page": "/agent/chains", "consumer": "app/agent/chains/page.tsx", "renderedIn": "components/chain/ChainsWorkspace.tsx", "fixture": {"source": "app/dev/canonical/ChainsCardSpecimens.tsx", "exportName": "ChainSetupCardSpecimen"}}},
  "chains-card-free": {"source": "components/chain/FutureGlassChains.tsx", "exportName": "ChainSetupRow", "variants": ["Future Glass Chains"], "states": ["confirmed chain-free", "on hold", "saving", "reopen setup", "empty", "loading", "unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse ChainSetupRow for the Chains context.", "gallery": true, "composition": {"page": "/agent/chains", "consumer": "app/agent/chains/page.tsx", "renderedIn": "components/chain/ChainsWorkspace.tsx", "fixture": {"source": "app/dev/canonical/ChainsCardSpecimens.tsx", "exportName": "ChainFreeCardSpecimen"}}},
  "files-view-tabs": {"source": "components/transactions/FilesWorkspace.tsx", "exportName": "FilesViewTabs", "variants": ["All / My Files"], "states": ["pipeline", "list", "forecast", "map"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse FilesViewTabs for this Files context.", "gallery": false},
  "files-status-tabs": {"source": "components/transactions/TransactionListWithSearch.tsx", "exportName": "FilesStatusTabs", "variants": ["All / My Files"], "states": ["all", "active", "on hold", "completed", "withdrawn", "counts"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse FilesStatusTabs for this Files context.", "gallery": false},
  "files-address-search": {"source": "components/transactions/TransactionListWithSearch.tsx", "exportName": "FilesAddressSearch", "variants": ["All / My Files"], "states": ["empty", "hover", "focus", "clear"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse FilesAddressSearch for this Files context.", "gallery": false},
  "files-card-portfolio": {"source": "components/transactions/FilesStatStrip.tsx", "exportName": "FilesStatStrip", "variants": ["All / My Files"], "states": ["populated", "risk selected", "quiet selected", "empty", "loading", "unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["shared-animated-number"], "applicability": "future-glass", "replacementGuidance": "Reuse FilesStatStrip for this Files context.", "gallery": true, "composition": {"page": "/agent/transactions", "consumer": "app/agent/transactions/(list)/page.tsx", "renderedIn": "components/transactions/FilesWorkspace.tsx", "fixture": {"source": "app/dev/canonical/FilesCardSpecimens.tsx", "exportName": "FilesPortfolioCardSpecimen"}}},
  "files-card-table": {"source": "components/transactions/TransactionListWithSearch.tsx", "exportName": "TransactionListWithSearch", "variants": ["All / My Files"], "states": ["all", "active", "on hold", "completed", "withdrawn", "all files", "my files", "many", "compact", "search", "filtered empty", "loading", "unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["files-status-tabs", "files-address-search", "files-sort-menu", "files-filter-menu"], "applicability": "future-glass", "replacementGuidance": "Reuse TransactionListWithSearch for this Files context.", "gallery": true, "composition": {"page": "/agent/transactions", "consumer": "app/agent/transactions/(list)/page.tsx", "renderedIn": "components/transactions/FilesWorkspace.tsx", "fixture": {"source": "app/dev/canonical/FilesCardSpecimens.tsx", "exportName": "FilesTableCardSpecimen"}}},
  "automation-destination-tabs": {"source": "components/automated-emails/FutureGlassAutomation.tsx", "exportName": "AutomationDestinationTabs", "variants": ["Future Glass Automated emails"], "states": ["by sale when eligible", "schedule", "history", "problems", "insights"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse AutomationDestinationTabs in the Automated emails workspace.", "gallery": false},
  "automation-configured-runs": {"source": "components/automated-emails/FutureGlassAutomation.tsx", "exportName": "ConfiguredChaseRuns", "variants": ["Future Glass Automated emails"], "states": ["collapsed", "expanded"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse ConfiguredChaseRuns in the Automated emails workspace.", "gallery": false},
  "automation-checklist-filters": {"source": "app/agent/automated-emails/AutomatedEmailsListView.tsx", "exportName": "AutomationChecklistFilters", "variants": ["Future Glass Automated emails"], "states": ["types", "recipients", "statuses", "unselected", "multiple selected"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["files-filter-menu"], "applicability": "future-glass", "replacementGuidance": "Reuse AutomationChecklistFilters in the Automated emails workspace.", "gallery": false},
  "automation-email-toolbar": {"source": "app/agent/automated-emails/AutomatedEmailsListView.tsx", "exportName": "AutomationToolbar", "variants": ["Future Glass Automated emails"], "states": ["empty", "search", "categories", "roles", "statuses", "date", "clear", "CSV export"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["automation-checklist-filters", "reminders-search-field", "shared-date-field", "automation-export-action"], "applicability": "future-glass", "replacementGuidance": "Reuse AutomationToolbar in the Automated emails workspace.", "gallery": false},
  "automation-export-action": {"source":"app/agent/automated-emails/AutomatedEmailsListView.tsx","exportName":"AutomationExportAction","variants":["Future Glass Automated emails"],"states":["ready","CSV download"],"ruleIds":["contract.components","contract.interaction"],"dependencies":[],"applicability":"future-glass","replacementGuidance":"Use the shared export action with the authorised current-view export URL.","gallery":true},
  "clients-header": {"source":"components/progression/FutureClients.tsx","exportName":"FutureClients","variants":["FutureClients","Business identity and actions"],"states":["First use","Mixed portfolio","Read only"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-action-buttons","shared-account-primary-button","client-editor","hub-operational-drawer"],"applicability":"future-glass","replacementGuidance":"Use the production FutureClients renderer. Review Business identity and actions at /dev/canonical#clients-header.","gallery":true,"composition":{"page":"/agent/clients","consumer":"app/agent/clients/page.tsx","renderedIn":"app/agent/clients/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "clients-requests": {"source":"components/progression/FutureClients.tsx","exportName":"ConnectionRequests","variants":["ConnectionRequests","Connection requests","Incoming","Sent","Confirm or cancel","Accept","Decline","Withdraw","View all","Retry","Resolved elsewhere"],"states":["Mixed requests","Incoming only","Sent only","Empty","Large collection","Drawer retry","No message","Long name and message","Missing branding","Read only","Failure then retry","Resolved elsewhere","Loading","Refreshing","Unavailable"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-collection-footer","hub-operational-drawer","shared-contextual-pill","client-glass-tabs","shared-animated-number","shared-skeleton","hub-operational-compact-empty","hub-triage-error","client-mark","shared-popover","shared-action-buttons","shared-account-primary-button","client-feedback"],"applicability":"future-glass","replacementGuidance":"Use the production ConnectionRequests renderer. Review Connection requests at /dev/canonical#clients-requests.","gallery":true,"composition":{"page":"/agent/clients","consumer":"app/agent/clients/page.tsx","renderedIn":"app/agent/clients/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "clients-commercial": {"source":"components/progression/FutureClients.tsx","exportName":"CommercialPerformance","variants":["CommercialPerformance","Commercial performance","This month","All time","Collapsed","Expanded","Keyboard","Touch"],"states":["Mixed portfolio","Two agencies","Large","Partial","Loading","Unavailable","Long names","One active agency","No sales","Zero fees","Missing fees","Restricted","Historical only","Zero values","Large figures"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-glass-tabs","shared-action-buttons","shared-skeleton","client-amount","shared-animated-number"],"applicability":"future-glass","replacementGuidance":"Use the production CommercialPerformance renderer. Review Commercial performance at /dev/canonical#clients-commercial.","gallery":true,"composition":{"page":"/agent/clients","consumer":"app/agent/clients/page.tsx","renderedIn":"app/agent/clients/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "clients-follow-up": {"source":"components/progression/FutureClients.tsx","exportName":"ClientFollowUp","variants":["ClientFollowUp","Client follow-up","preview","View all drawer","resolution","retry"],"states":["Mixed requirements","Pricing required","Invitation expired","Setup pending","Two requirements","Large portfolio","Payment method required","Plan paused","Business and agencies","All caught up","Historical only","Read only","Restricted","Long agency name","Missing branding","Partial information","Loading","Refreshing","Unavailable","Resolve requirements"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-collection-footer","hub-operational-drawer","client-mark","shared-contextual-pill","diary-positive-empty","neutral-card-empty","shared-skeleton","hub-triage-error","shared-action-buttons","shared-animated-number"],"applicability":"future-glass","replacementGuidance":"Use the production ClientFollowUp renderer. Review Client follow-up at /dev/canonical#clients-follow-up.","gallery":true,"composition":{"page":"/agent/clients","consumer":"app/agent/clients/page.tsx","renderedIn":"app/agent/clients/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "clients-agency": {"source":"components/progression/FutureClients.tsx","exportName":"AgencyCard","variants":["AgencyCard","Agency portfolio card"],"states":["Active","Single active agency","Partial","Percentage","Tiered","Tenure","All exchanged","Setup pending","Ready for first sale","Ready · setup pending","First sale transition","Historical only","No pricing","Independent","Large figures","Large counts","Zero values","Missing fees","Missing prices","Missing contact","Multiple people","Missing branding","Failed logo","Long name","Bright branding","Dark branding","Restricted","Read only","Card required","Plan paused","Loading","Refreshing","Unavailable"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-mark","client-live-portfolio","contact-avatar","enquiry-contact","shared-contextual-pill","shared-animated-number","shared-action-buttons","shared-account-primary-button","shared-skeleton","hub-triage-error"],"applicability":"future-glass","replacementGuidance":"Use the production AgencyCard renderer. Review Agency portfolio card at /dev/canonical#clients-agency.","gallery":true,"composition":{"page":"/agent/clients","consumer":"app/agent/clients/page.tsx","renderedIn":"app/agent/clients/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "clients-removed-trigger": {"source":"components/progression/FutureClients.tsx","exportName":"RemovedClientsTrigger","variants":["Removed clients trigger","AgenciesToolbar"],"states":["Toolbar","Empty","One agency","Several agencies","Large count","No active agencies","Loading","Restricted"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-contextual-pill","shared-animated-number","shared-skeleton"],"applicability":"future-glass","replacementGuidance":"Review Removed clients trigger at /dev/canonical#clients-removed-trigger","gallery":true,"composition":{"page":"/agent/clients","consumer":"app/agent/clients/page.tsx","renderedIn":"app/agent/clients/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "clients-removed": {"source":"components/progression/FutureClients.tsx","exportName":"RemovedClients","variants":["Removed clients drawer","Reinstate"],"states":["Several agencies","One agency","Large collection","Matching search","No matches","Empty","Read only","Restricted","Loading","Refreshing","Unavailable","Confirm or cancel","Processing","Failure then retry","Resolved elsewhere","Final reinstatement"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["clients-removed-trigger","client-mark","shared-action-buttons","client-feedback","hub-operational-drawer","shared-floating-label-input","neutral-card-empty","hub-triage-error","shared-skeleton","shared-contextual-pill","shared-animated-number"],"applicability":"future-glass","replacementGuidance":"Review Removed clients drawer at /dev/canonical#clients-removed","gallery":true,"composition":{"page":"/agent/clients","consumer":"app/agent/clients/page.tsx","renderedIn":"app/agent/clients/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "clients-collection": {"source":"components/progression/FutureClients.tsx","exportName":"FutureClients","variants":["FutureClients","Agency collection and filters"],"states":["Mixed portfolio","One agency","Small portfolio","Large","Removed only","Read only","Loading","Unavailable"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["clients-removed","clients-agency","client-glass-tabs","reminders-search-field","neutral-card-empty"],"applicability":"future-glass","replacementGuidance":"Use the production FutureClients renderer. Review Agency collection and filters at /dev/canonical#clients-collection.","gallery":true,"composition":{"page":"/agent/clients","consumer":"app/agent/clients/page.tsx","renderedIn":"app/agent/clients/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "agency-identity": {"source":"components/progression/FutureAgency.tsx","exportName":"FutureAgency","variants":["FutureAgency","Agency identity and navigation","AgencyHeaderLoading","One row","Two rows","Compact menu"],"states":["Established","Setup pending","One person","Large team","Long names","Missing role","Missing contact","Missing logo","Failed logo","Independent","Removed","Restricted","Editing","Validation","Processing","Failure and retry","Action fails","Another agency","Loading","Refreshing","Unavailable"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-glass-tabs","shared-floating-label-input","shared-action-buttons","contact-avatar","shared-skeleton","collection-choice-menu","enquiry-contact","client-feedback","client-mesh"],"applicability":"future-glass","replacementGuidance":"Use the production FutureAgency renderer. Review Agency identity and navigation at /dev/canonical#agency-identity.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "agency-launch": {"source":"components/progression/FirstSale.tsx","exportName":"FirstSale","variants":["FirstSale","First sale"],"states":["New agency","Pricing required","Invalid pricing","Flat","Percentage","Tenure","Tiered","Zero fees","Pricing agreed","No sales","Independent","Card required","Plan paused","Pricing and billing","Billing unavailable","Import closed","Archived without sales","Historical","Read only","Restricted financial access","Long agency name","Large fees","Extensive tiers","Loading","Ready loading","Refreshing","Unavailable","Editor opened","Initial save fails"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-sale-pathways","client-sale-entry","shared-action-buttons","shared-account-primary-button","shared-contextual-pill","shared-animated-number","shared-skeleton","client-feedback"],"applicability":"future-glass","replacementGuidance":"Review First sale at /dev/canonical#agency-launch.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "agency-first-pair": {"source":"components/progression/FutureAgency.tsx","exportName":"FutureAgency","variants":["FutureAgency","First sale and Agency setup"],"states":["New agency","Pricing agreed","No sales","Tiered","Tenure","Independent","Plan paused","Pricing and billing"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["agency-launch","agency-setup"],"applicability":"future-glass","replacementGuidance":"Review First sale and Agency setup at /dev/canonical#agency-first-pair.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "client-sale-pathways": {"source":"components/progression/SalePathways.tsx","exportName":"SalePathways","variants":["SalePathways","Sale pathways"],"states":["Both pathways","New sale only"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-action-buttons"],"applicability":"future-glass","replacementGuidance":"Review Sale pathways at /dev/canonical#client-sale-pathways.","gallery":true},
  "agency-setup": {"source":"components/progression/AgencySetup.tsx","exportName":"AgencySetup","variants":["AgencySetup","Agency setup"],"states":["New agency","Valid invitation","Expired invitation","Processing","Invitation failure","Established","No sales","Logo only","Colour only","Independent","Missing contact","Missing role","Long names","Wide logo","Failed logo","Uploading","Upload failure","Invalid file","Colour picker","Unsaved colour","Saving","Save failure","Standard studio","Read only","Restricted","Refreshing","Loading","Compact loading","Unavailable"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["agency-pending","agency-brand-sample","studio-colour-picker","shared-contextual-pill","shared-skeleton","shared-account-primary-button","shared-popover","client-feedback","shared-action-buttons"],"applicability":"future-glass","replacementGuidance":"Use the production AgencySetup renderer. Review Agency setup at /dev/canonical#agency-setup.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "agency-brand-sample": {"source":"components/progression/AgencySetup.tsx","exportName":"BrandSample","variants":["Brand email sample"],"states":["Default","With logo","Standard studio"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-email-frame"],"applicability":"future-glass","replacementGuidance":"Reuse BrandSample in agency branding.","gallery":true},
  "studio-colour-picker": {"source":"components/account/v2/BrandColorPicker.tsx","exportName":"BrandColorPicker","variants":["Studio colour picker"],"states":["Default","Light","Dark"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-action-buttons"],"applicability":"future-glass","replacementGuidance":"Reuse BrandColorPicker in agency branding.","gallery":true},
  "agency-exchange": {"source":"components/progression/ExchangeInstrument.tsx","exportName":"ExchangePerformance","variants":["ExchangePerformance","Exchange performance"],"states":["Established","At target","Just above","Long exchange","Exceptional duration","Zero days","One day","Partial dates","No duration","No exchanges","No sales","Historical","Small sample","Large sample","Zero withdrawals","All exchanged","All withdrawn","Missing outcomes","Partial outcomes","Loading","Refreshing","Unavailable","Restricted"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-duration","client-outcomes","shared-skeleton","neutral-card-empty","shared-action-buttons"],"applicability":"future-glass","replacementGuidance":"Review Exchange performance at /dev/canonical#agency-exchange.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "agency-status": {"source":"components/progression/AgencyRows.tsx","exportName":"SalesStatus","variants":["SalesStatus","Sales by status"],"states":["Established","Active only","Historical","Large portfolio","One sale","Completed only","On hold only","Withdrawn only","Exchanged only","Large counts","Small share","Missing information","No sales","Loading","Refreshing","Unavailable","Restricted"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-status-distribution","shared-popover","shared-skeleton","neutral-card-empty","shared-action-buttons"],"applicability":"future-glass","replacementGuidance":"Review Sales by status at /dev/canonical#agency-status.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "agency-recent": {"source":"components/progression/AgencyRows.tsx","exportName":"RecentSales","variants":["RecentSales","Recent sales"],"states":["Established","Active only","Historical","Large portfolio","One sale","Missing photos","Failed photo","Missing information","Long addresses","No dates","No eligible records","No sales","Loading","Refreshing","Unavailable","Restricted"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-recent-property","shared-skeleton","neutral-card-empty","shared-action-buttons"],"applicability":"future-glass","replacementGuidance":"Review Recent sales at /dev/canonical#agency-recent.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "agency-sales-overview": {"source":"components/progression/FutureAgency.tsx","exportName":"FutureAgency","variants":["FutureAgency","Sales in agency overview"],"states":["Established","Setup pending","Expired invitation","Connected","Existing sales without pricing","Partial data","Large portfolio","Long addresses","Missing information"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["agency-status","agency-recent","agency-exchange","agency-contribution","agency-setup"],"applicability":"future-glass","replacementGuidance":"Review Sales in agency overview at /dev/canonical#agency-sales-overview.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "agency-contribution": {"source":"components/progression/CommercialContribution.tsx","exportName":"CommercialContribution","variants":["CommercialContribution","Commercial contribution"],"states":["Established","Existing sales without pricing","Partial earned","Partial expected","Partial data","Missing fees","Zero fees","Historical","All exchanged","Large figures","Read only","Restricted","Loading","Refreshing","Unavailable"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-animated-number","shared-contextual-pill","shared-action-buttons","shared-skeleton","neutral-card-empty"],"applicability":"future-glass","replacementGuidance":"Review Commercial contribution at /dev/canonical#agency-contribution.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "agency-pending": {"source":"components/progression/AgencySetup.tsx","exportName":"AccountAccess","variants":["AccountAccess","Compact account access"],"states":["Setup pending","Expired invitation","No expiry","Connected","Independent","Missing contact","Long names","Read only","Restricted","Loading","Unavailable","Processing","Invitation failure"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["contact-avatar","shared-action-buttons","shared-contextual-pill","shared-skeleton","client-feedback"],"applicability":"future-glass","replacementGuidance":"Review Compact account access at /dev/canonical#agency-pending.","gallery":true},
  "agency-ledger": {"source":"components/progression/FutureAgency.tsx","exportName":"FutureAgency","variants":["FutureAgency","Progression fees"],"states":["Established","Historical","Partial data","Zero fees","No sales"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-income"],"applicability":"future-glass","replacementGuidance":"Use the production FutureAgency renderer. Review Progression fees at /dev/canonical#agency-ledger.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "agency-pricing": {"source":"components/progression/FutureAgency.tsx","exportName":"FutureAgency","variants":["FutureAgency","Pricing agreement","edit","save","retry"],"states":["Flat","Tiered","Percentage","Tenure","Save fails"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-rate-card","shared-action-buttons"],"applicability":"future-glass","replacementGuidance":"Use the production FutureAgency renderer. Review Pricing agreement at /dev/canonical#agency-pricing.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "agency-invoice": {"source":"components/progression/FutureAgency.tsx","exportName":"FutureAgency","variants":["FutureAgency","Current invoice","pending","retry","sent","preview"],"states":["Invoice ready","Large portfolio","Zero fees","Unknown terms","Partial data","Missing recipient","Missing completion date","Nothing to invoice","Invoice loading","Invoice unavailable","Invoice failure","Invoice sent"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-period-statement","shared-action-buttons"],"applicability":"future-glass","replacementGuidance":"Use the production FutureAgency renderer. Review Current invoice at /dev/canonical#agency-invoice.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "agency-history": {"source":"components/progression/FutureAgency.tsx","exportName":"FutureAgency","variants":["FutureAgency","Invoice history"],"states":["Several invoices","One invoice","No invoices","History unavailable"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-action-buttons"],"applicability":"future-glass","replacementGuidance":"Use the production FutureAgency renderer. Review Invoice history at /dev/canonical#agency-history.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "agency-main": {"source":"components/progression/AgencyRoster.tsx","exportName":"AgencyRoster","variants":["AgencyRoster","Main contact"],"states":["Established","Setup pending","Independent","No director","Action fails"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-directory"],"applicability":"future-glass","replacementGuidance":"Use the production AgencyRoster renderer. Review Main contact at /dev/canonical#agency-main.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "agency-colleagues": {"source":"components/progression/AgencyRoster.tsx","exportName":"AgencyRoster","variants":["AgencyRoster","Colleagues","invite","edit","remove","file access"],"states":["Established","Independent","Expired invitation","Action fails"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-directory"],"applicability":"future-glass","replacementGuidance":"Use the production AgencyRoster renderer. Review Colleagues at /dev/canonical#agency-colleagues.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "agency-invite": {"source":"components/progression/AgencyRoster.tsx","exportName":"AgencyRoster","variants":["AgencyRoster","Invite a colleague"],"states":["One person","Action fails"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-directory","shared-floating-label-input"],"applicability":"future-glass","replacementGuidance":"Use the production AgencyRoster renderer. Review Invite a colleague at /dev/canonical#agency-invite.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "agency-removed-people": {"source":"components/progression/AgencyRoster.tsx","exportName":"AgencyRoster","variants":["AgencyRoster","Removed colleagues"],"states":["Established","Action fails"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-directory"],"applicability":"future-glass","replacementGuidance":"Use the production AgencyRoster renderer. Review Removed colleagues at /dev/canonical#agency-removed-people.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "agency-login": {"source":"components/progression/FutureAgency.tsx","exportName":"FutureAgency","variants":["FutureAgency","Account access"],"states":["Established","Setup pending","Independent pending","Action fails"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["contact-avatar","shared-action-buttons","client-feedback"],"applicability":"future-glass","replacementGuidance":"Use the production FutureAgency renderer. Review Account access at /dev/canonical#agency-login.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "agency-relationship": {"source":"components/progression/FutureAgency.tsx","exportName":"FutureAgency","variants":["FutureAgency","Client relationship"],"states":["Established","Historical","Removed","Action fails"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-action-buttons","client-feedback"],"applicability":"future-glass","replacementGuidance":"Use the production FutureAgency renderer. Review Client relationship at /dev/canonical#agency-relationship.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "client-team-members": {"source":"components/progression/BusinessTeamView.tsx","exportName":"BusinessTeamView","variants":["BusinessTeamView","Team management and invitations","invite","confirm","resend","remove","reinstate"],"states":["Full team","Owner only","Pending invitations","Removed members"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["contact-avatar","shared-future-glass-switch","hub-operational-drawer","client-feedback","shared-action-buttons","shared-floating-label-input"],"applicability":"future-glass","replacementGuidance":"Use the production BusinessTeamView renderer. Review Team management and invitations at /dev/canonical#client-team-members.","gallery":true,"composition":{"page":"/agent/team","consumer":"app/(business-settings)/agent/team/page.tsx","renderedIn":"app/(business-settings)/agent/team/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "client-example-portfolio": {"source":"components/progression/ExamplePortfolio.tsx","exportName":"ExamplePortfolio","variants":["ExamplePortfolio","Illustrative portfolio"],"states":["Example agencies","All agencies","One agency","Selector open"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-animated-number","client-mark","shared-popover"],"applicability":"future-glass","replacementGuidance":"Use the production ExamplePortfolio renderer. Review Illustrative portfolio at /dev/canonical#client-example-portfolio.","gallery":true},
  "client-duration": {"source":"components/progression/ExchangeInstrument.tsx","exportName":"ExchangeDuration","variants":["ExchangeDuration","Exchange duration benchmark"],"states":["Established","At target","Just above","Long exchange","Exceptional duration","Zero days","One day","Partial dates","No duration","No exchanges","No sales","Historical","Small sample","Large sample","Loading"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-animated-number","shared-skeleton","neutral-card-empty"],"applicability":"future-glass","replacementGuidance":"Review Exchange duration benchmark at /dev/canonical#client-duration.","gallery":true},
  "client-outcomes": {"source":"components/progression/ExchangeInstrument.tsx","exportName":"SaleOutcomes","variants":["SaleOutcomes","Sale outcomes"],"states":["Established","Historical","No exchanges","No sales","Small sample","Large sample","Zero withdrawals","All exchanged","All withdrawn","Missing outcomes","Partial outcomes","Loading"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-animated-number","shared-skeleton"],"applicability":"future-glass","replacementGuidance":"Review Sale outcomes at /dev/canonical#client-outcomes.","gallery":true},
  "client-status-distribution": {"source":"components/progression/AgencyRows.tsx","exportName":"StatusDistribution","variants":["StatusDistribution","Sales status distribution"],"states":["Established","Active only","Historical","Large portfolio","One sale","Completed only","On hold only","Withdrawn only","Exchanged only","Large counts","Small share","No sales"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-animated-number","neutral-card-empty"],"applicability":"future-glass","replacementGuidance":"Review Sales status distribution at /dev/canonical#client-status-distribution.","gallery":true},
  "client-recent-property": {"source":"components/progression/AgencyRows.tsx","exportName":"RecentProperty","variants":["RecentProperty","Recent property row"],"states":["Established","Missing photos","Failed photo","Missing information","Long addresses","No dates","Historical","On hold only","Exchanged only"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-property-thumb"],"applicability":"future-glass","replacementGuidance":"Review Recent property row at /dev/canonical#client-recent-property.","gallery":true},
  "client-income": {"source":"components/progression/FutureAgency.tsx","exportName":"Income","variants":["Income","Commercial figures"],"states":["Established","Compact","Partial data","Zero fees","Historical"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-animated-number"],"applicability":"future-glass","replacementGuidance":"Use the production Income renderer. Review Commercial figures at /dev/canonical#client-income.","gallery":true},
  "client-amount": {"source":"components/progression/FutureClients.tsx","exportName":"Amount","variants":["Amount","Financial amount"],"states":["Known","Partial data","Missing fees","Zero fees"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-animated-number"],"applicability":"future-glass","replacementGuidance":"Use the production Amount renderer. Review Financial amount at /dev/canonical#client-amount.","gallery":true},
  "client-mark": {"source":"components/progression/FutureClients.tsx","exportName":"Mark","variants":["Mark","Agency mark"],"states":["Logo","Fallback"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-skeleton","client-mesh"],"applicability":"future-glass","replacementGuidance":"Use the production Mark renderer. Review Agency mark at /dev/canonical#client-mark.","gallery":true},
  "client-fee-help": {"source":"components/progression/ClientForm.tsx","exportName":"FeeHelp","variants":["FeeHelp","Client fee guidance"],"states":["Open guidance"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-popover"],"applicability":"future-glass","replacementGuidance":"Use the production FeeHelp renderer. Review Client fee guidance at /dev/canonical#client-fee-help.","gallery":true},
  "client-studio-help": {"source":"components/progression/BrandStudio.tsx","exportName":"Help","variants":["Help","Studio information popover"],"states":["Sender details","Reply details"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-popover"],"applicability":"future-glass","replacementGuidance":"Use the production Help renderer. Review Studio information popover at /dev/canonical#client-studio-help.","gallery":true},
  "client-mesh": {"source":"components/progression/AgencyMeshMark.tsx","exportName":"AgencyMeshMark","variants":["AgencyMeshMark","Generated agency mark"],"states":["Short name","Long name"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":[],"applicability":"future-glass","replacementGuidance":"Use the production AgencyMeshMark renderer. Review Generated agency mark at /dev/canonical#client-mesh.","gallery":true},
  "client-setting-row": {"source":"components/progression/ClientSetting.tsx","exportName":"SettingSwitch","variants":["SettingSwitch","Business setting switch"],"states":["On","Off","Locked"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-future-glass-switch"],"applicability":"future-glass","replacementGuidance":"Use the production SettingSwitch renderer. Review Business setting switch at /dev/canonical#client-setting-row.","gallery":true},
  "client-setting": {"source":"components/progression/ClientSetting.tsx","exportName":"ClientSetting","variants":["ClientSetting","Setting and save action"],"states":["Editable","Pending","Disabled"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-setting-row","shared-account-primary-button"],"applicability":"future-glass","replacementGuidance":"Use the production ClientSetting renderer. Review Setting and save action at /dev/canonical#client-setting.","gallery":true},
  "client-money": {"source":"components/progression/AgencyPricing.tsx","exportName":"Money","variants":["Money","Pricing amount input"],"states":["Set fee","Blank","Zero","Locked"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-floating-label-input"],"applicability":"future-glass","replacementGuidance":"Use the production Money renderer. Review Pricing amount input at /dev/canonical#client-money.","gallery":true},
  "client-live-portfolio": {"source":"components/progression/FutureClients.tsx","exportName":"LivePortfolio","variants":["LivePortfolio","Live portfolio","Sales history","Keyboard","Touch","Reduced motion"],"states":["Shared portfolio","Small share","Single active agency","Historical only","Large counts","Bright branding","Dark branding","No branding"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-animated-number"],"applicability":"future-glass","replacementGuidance":"Use the production LivePortfolio renderer. Review Live portfolio at /dev/canonical#client-live-portfolio.","gallery":true},
  "client-exchange-instrument": {"source":"components/progression/ExchangeInstrument.tsx","exportName":"ExchangeInstrument","variants":["ExchangeInstrument"],"states":["target","long duration","no duration","status filtering"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["agency-exchange","agency-status"],"applicability":"future-glass","replacementGuidance":"Review within the containing Clients specimen and its signed-in workflow.","gallery":false},
  "client-collection-footer": {"source":"components/progression/FutureClients.tsx","exportName":"CollectionFooter","variants":["Displayed and total counts","View all"],"states":["Incoming requests","Sent requests","Agencies"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-contextual-pill","shared-animated-number"],"applicability":"future-glass","replacementGuidance":"Use below complete preview items. Show counts in the same unit and open the matching collection. Exercise drawers in Connection requests and Client follow-up.","gallery":true},
  "client-settings-directory": {"source":"components/progression/SettingsDirectory.tsx","exportName":"SettingsDirectory","variants":["SettingsDirectory","Contextual settings navigation","wide","compact drawer"],"states":["Agency settings","Business settings"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["hub-operational-drawer","shared-action-buttons"],"applicability":"future-glass","replacementGuidance":"Use the production SettingsDirectory renderer. Review Contextual settings navigation at /dev/canonical#client-settings-directory.","gallery":true},
  "client-glass-tabs": {"source":"components/futureglass/liquid-glass/glass-tabs.tsx","exportName":"GlassTabs","variants":["GlassTabs"],"states":["selected","multi-row","keyboard"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":[],"applicability":"future-glass","replacementGuidance":"Review within the containing Clients specimen and its signed-in workflow.","gallery":false},
  "client-feedback": {"source":"components/layout/futureglass/shell-feedback.tsx","exportName":"ShellFeedbackIsland","variants":["ShellFeedbackIsland"],"states":["pending","success","error"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":[],"applicability":"future-glass","replacementGuidance":"Review within the containing Clients specimen and its signed-in workflow.","gallery":false},
  "client-colour-input": {"source":"components/account/v2/BrandColourInput.tsx","exportName":"BrandColourInput","variants":["BrandColourInput","Brand colour input"],"states":["Agency colour","Light colour"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":[],"applicability":"future-glass","replacementGuidance":"Use the production BrandColourInput renderer. Review Brand colour input at /dev/canonical#client-colour-input.","gallery":true},
  "client-editor": {"source":"components/progression/ClientForm.tsx","exportName":"ClientForm","variants":["ClientForm","Add or connect a client"],"states":["New agency","Failure then retry","Invitation failed","Read only"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-glass-tabs","client-fee-help","shared-floating-label-input","shared-account-primary-button","client-feedback"],"applicability":"future-glass","replacementGuidance":"Use the production ClientForm renderer. Review Add or connect a client at /dev/canonical#client-editor.","gallery":true},
  "client-rate-card": {"source":"components/progression/AgencyPricing.tsx","exportName":"AgencyPricing","variants":["AgencyPricing","Pricing editor","dirty","invalid","save","retry"],"states":["Flat editor","Tiered editor","Percentage editor","Tenure editor","Unconfigured pricing","Initial save fails","Save fails"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-glass-tabs","shared-floating-label-input","client-feedback","shared-animated-number","shared-action-buttons","client-money"],"applicability":"future-glass","replacementGuidance":"Use the production AgencyPricing renderer. Review Pricing editor at /dev/canonical#client-rate-card.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "client-import": {"source":"components/progression/BringInSaleDrawer.tsx","exportName":"BringInSaleDrawer","variants":["BringInSaleDrawer","Bring in a sale"],"states":["Open migration","Failure then retry"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["hub-operational-drawer","shared-action-buttons","client-feedback"],"applicability":"future-glass","replacementGuidance":"Use the production BringInSaleDrawer renderer. Review Bring in a sale at /dev/canonical#client-import.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "client-card-gate": {"source":"components/progression/AddCardGateModal.tsx","exportName":"AddCardGateModal","variants":["AddCardGateModal","Payment prerequisite"],"states":["Card required","Plan paused"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["hub-operational-drawer"],"applicability":"future-glass","replacementGuidance":"Use the production AddCardGateModal renderer. Review Payment prerequisite at /dev/canonical#client-card-gate.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "client-sale-entry": {"source":"components/progression/BusinessSalesActions.tsx","exportName":"BusinessSalesActions","variants":["BusinessSalesActions","Sale entry actions"],"states":["Add sale","Import open","Compact","Card required","Plan paused"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-import","client-card-gate","shared-action-buttons","shared-account-primary-button"],"applicability":"future-glass","replacementGuidance":"Use the production BusinessSalesActions renderer. Review Sale entry actions at /dev/canonical#client-sale-entry.","gallery":true},
  "client-period-statement": {"source":"components/progression/AgencyInvoice.tsx","exportName":"AgencyInvoice","variants":["AgencyInvoice"],"states":["preview","issued","blocked"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-feedback","shared-popover","shared-skeleton","shared-action-buttons"],"applicability":"future-glass","replacementGuidance":"Review within the containing Clients specimen and its signed-in workflow.","gallery":false},
  "client-properties": {"source":"components/progression/AgencySales.tsx","exportName":"AgencySales","variants":["AgencySales"],"states":["active","history","filtered empty"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-sale-entry","client-glass-tabs","contact-avatar","shared-property-thumb","shared-popover","shared-action-buttons","reminders-search-field"],"applicability":"future-glass","replacementGuidance":"Review within the containing Clients specimen and its signed-in workflow.","gallery":false},
  "client-directory": {"source":"components/progression/AgencyRoster.tsx","exportName":"AgencyRoster","variants":["AgencyRoster"],"states":["pending","active","independent","removed"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-feedback","contact-avatar","hub-operational-drawer","shared-future-glass-switch","shared-floating-label-input","shared-action-buttons","shared-popover"],"applicability":"future-glass","replacementGuidance":"Review within the containing Clients specimen and its signed-in workflow.","gallery":false},
  "client-email-frame": {"source":"components/progression/BrandStudio.tsx","exportName":"MailFrame","variants":["MailFrame","Communication preview"],"states":["Preview","Interactive","Thumbnail","Loading"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-skeleton"],"applicability":"future-glass","replacementGuidance":"Use the production MailFrame renderer. Review Communication preview at /dev/canonical#client-email-frame.","gallery":true},
  "client-domain": {"source":"components/verified-emails/DomainAuthFlow.tsx","exportName":"DomainAuthFlow","variants":["DomainAuthFlow"],"states":["DNS pending","DNS failure","DNS verified"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-floating-label-input"],"applicability":"future-glass","replacementGuidance":"Review within the containing Clients specimen and its signed-in workflow.","gallery":false},
  "client-sender": {"source":"components/progression/SenderStudio.tsx","exportName":"SenderStudio","variants":["SenderStudio"],"states":["Platform default","Agency default","Choose method","Address entry","Invalid address","Pending verification","Invalid link","Verification processing","Verification failed","Resend failure","Verified","Replacing sender","Domain entry","DNS generated","DNS collection","Provider selected","Provider unknown","Long DNS values","DNS ready","DNS pending","Partial DNS","DNS failure","Resumed domain","Activation required","Domain active","IT handoff","IT failure","IT submitted","Missing branding","Long address","Read only","Restricted","Expired session","Loading","DNS loading","Refreshing","Partial information","Unavailable"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-sender-art","shared-sender-confirmation","shared-sender-preview","shared-current-sender","shared-sender-paths","shared-verify-address","shared-dns-navigator","shared-dns-collection","shared-dns-result","shared-dns-provider","shared-dns-handoff","shared-dns-record","client-feedback","client-studio-help","shared-skeleton","shared-floating-label-input","shared-action-buttons"],"applicability":"future-glass","replacementGuidance":"Review within the containing Clients specimen and its signed-in workflow.","gallery":false},
  "client-replies": {"source":"components/progression/BrandConnections.tsx","exportName":"RepliesStudio","variants":["RepliesStudio"],"states":["consent","reconnect","disconnect"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-feedback","shared-popover","shared-floating-label-input","client-studio-help","client-glass-tabs","shared-action-buttons"],"applicability":"future-glass","replacementGuidance":"Review within the containing Clients specimen and its signed-in workflow.","gallery":false},
  "client-signature": {"source":"components/account/v2/EmailSignatureCard.tsx","exportName":"EmailSignatureCard","variants":["EmailSignatureCard"],"states":["basic","image","custom"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-feedback","client-email-frame"],"applicability":"future-glass","replacementGuidance":"Review within the containing Clients specimen and its signed-in workflow.","gallery":false},
  "client-studio": {"source":"components/account/v2/EmailStudio.tsx","exportName":"EmailStudio","variants":["EmailStudio"],"states":["gallery","preview","draft"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-feedback","client-colour-input","client-email-frame","client-glass-tabs","shared-future-glass-switch"],"applicability":"future-glass","replacementGuidance":"Review within the containing Clients specimen and its signed-in workflow.","gallery":false},
  "client-email-brand": {"source":"components/account/v2/EmailBrandingStudio.tsx","exportName":"EmailBrandingStudio","variants":["EmailBrandingStudio"],"states":["solid","gradient"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-feedback","client-colour-input","client-email-frame","client-glass-tabs"],"applicability":"future-glass","replacementGuidance":"Review within the containing Clients specimen and its signed-in workflow.","gallery":false},
  "client-business-identity": {"source":"components/progression/BusinessIdentityForm.tsx","exportName":"BusinessIdentityForm","variants":["BusinessIdentityForm","Business identity"],"states":["Named business","Short name"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-floating-label-input","client-feedback","shared-action-buttons"],"applicability":"future-glass","replacementGuidance":"Use the production BusinessIdentityForm renderer. Review Business identity at /dev/canonical#client-business-identity.","gallery":true,"composition":{"page":"/agent/settings/business","consumer":"app/(business-settings)/agent/settings/business/page.tsx","renderedIn":"app/(business-settings)/agent/settings/business/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "client-business-vat-form": {"source":"components/progression/BusinessVatForm.tsx","exportName":"BusinessVatForm","variants":["BusinessVatForm","VAT registration"],"states":["Registered","Not registered"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-feedback","shared-future-glass-switch","shared-action-buttons","client-setting"],"applicability":"future-glass","replacementGuidance":"Use the production BusinessVatForm renderer. Review VAT registration at /dev/canonical#client-business-vat-form.","gallery":true,"composition":{"page":"/agent/settings/business","consumer":"app/(business-settings)/agent/settings/business/page.tsx","renderedIn":"app/(business-settings)/agent/settings/business/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "client-business-billing-point-form": {"source":"components/progression/BusinessBillingPointForm.tsx","exportName":"BusinessBillingPointForm","variants":["BusinessBillingPointForm","Billing point"],"states":["At exchange","At completion"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-feedback","shared-future-glass-switch","shared-action-buttons","client-setting"],"applicability":"future-glass","replacementGuidance":"Use the production BusinessBillingPointForm renderer. Review Billing point at /dev/canonical#client-business-billing-point-form.","gallery":true,"composition":{"page":"/agent/settings/business","consumer":"app/(business-settings)/agent/settings/business/page.tsx","renderedIn":"app/(business-settings)/agent/settings/business/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "client-business-automation-form": {"source":"components/progression/BusinessAutomationForm.tsx","exportName":"BusinessAutomationForm","variants":["BusinessAutomationForm","Business automations"],"states":["Recommended","Off"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-feedback","shared-future-glass-switch","shared-action-buttons","client-setting"],"applicability":"future-glass","replacementGuidance":"Use the production BusinessAutomationForm renderer. Review Business automations at /dev/canonical#client-business-automation-form.","gallery":true,"composition":{"page":"/agent/settings/business","consumer":"app/(business-settings)/agent/settings/business/page.tsx","renderedIn":"app/(business-settings)/agent/settings/business/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "client-invoice-schedule-form": {"source":"components/progression/InvoiceScheduleForm.tsx","exportName":"InvoiceScheduleForm","variants":["InvoiceScheduleForm","Invoice schedule"],"states":["Manual","Automatic","Reminders"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-feedback","shared-future-glass-switch","shared-action-buttons","client-setting"],"applicability":"future-glass","replacementGuidance":"Use the production InvoiceScheduleForm renderer. Review Invoice schedule at /dev/canonical#client-invoice-schedule-form.","gallery":true,"composition":{"page":"/agent/settings/business","consumer":"app/(business-settings)/agent/settings/business/page.tsx","renderedIn":"app/(business-settings)/agent/settings/business/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "shared-row-actions-menu": {"source":"components/account/chrome/RowActionsMenu.tsx","exportName":"RowActionsMenu","variants":["menu"],"states":["Closed","Single action","Multiple actions","Dismissed"],"ruleIds":["contract.surfaces","contract.interaction"],"dependencies":["shared-popover"],"applicability":"shared","replacementGuidance":"Reuse the row overflow menu with an accessible name for the specific record. The owner ledger shows single and multiple actions at /dev/canonical?view=clients#client-invoices-ledger.","gallery":false},
  "client-invoices-ledger": {"source":"components/progression/BusinessInvoicesLedger.tsx","exportName":"BusinessInvoicesLedger","variants":["BusinessInvoicesLedger","Issued invoices"],"states":["Mixed invoices","Void only","Empty","Change refused"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-feedback","shared-row-actions-menu"],"applicability":"future-glass","replacementGuidance":"Use the business owner’s ledger. Keep void history visible and restrict the menu to the PDF. See /dev/canonical?view=clients#client-invoices-ledger.","gallery":true,"composition":{"page":"/agent/settings/invoices","consumer":"app/(business-settings)/agent/settings/invoices/page.tsx","renderedIn":"app/(business-settings)/agent/settings/invoices/page.tsx","fixture":{"source":"app/dev/canonical/BusinessInvoicesSpecimen.tsx","exportName":"BusinessInvoicesSpecimen"}}},
  "clients-team": {"source":"components/progression/BusinessWorkspace.tsx","exportName":"BusinessWorkspace","variants":["BusinessWorkspace","BusinessTeamView","BusinessIdentityForm"],"states":["owner","assigned","all sales","pending","removed","confirm seat"],"ruleIds":["contract.components","contract.interaction"],"dependencies":["client-business-identity","client-team-members","client-business-vat-form","client-business-billing-point-form","client-invoice-schedule-form","client-business-automation-form","client-settings-directory"],"applicability":"future-glass","replacementGuidance":"Supplementary workspace preview. Review each complete card separately under Clients cards.","gallery":false,"composition":{"page":"/agent/settings/business","consumer":"app/(business-settings)/agent/settings/business/page.tsx","renderedIn":"app/(business-settings)/agent/settings/business/page.tsx","fixture":{"source":"app/dev/canonical/ClientTeamSpecimen.tsx","exportName":"ClientTeamSpecimen"}}},
  "clients-first-use": {"source":"components/progression/FutureClients.tsx","exportName":"FutureClients","variants":["FutureClients","First-use hero","add","connect","validation","saving","success","Live invitation preview"],"states":["First use","Failure then retry","Invitation failed","Read only","Loading","Unavailable"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-editor","client-example-portfolio","shared-skeleton","neutral-card-empty","shared-floating-label-input"],"applicability":"future-glass","replacementGuidance":"Use the production FutureClients renderer. Review First-use hero at /dev/canonical#clients-first-use.","gallery":true,"composition":{"page":"/agent/clients","consumer":"app/agent/clients/page.tsx","renderedIn":"app/agent/clients/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "clients-portfolio": {"source":"components/progression/FutureClients.tsx","exportName":"FutureClients","variants":["Portfolio","AgencyCard","Mixed portfolio","Setup pending","Ready for first sale","Active","Historical only","Requests","Removed clients"],"states":["Missing fees","Historical only","Active","Agency selection","Incoming request","Outgoing request","Requests","one","multiple","large","zero values","restricted","missing details","missing pricing","pending","search","refreshing","read only","loading","unavailable"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["clients-first-use","clients-header","clients-requests","clients-commercial","clients-follow-up","clients-agency","clients-removed","clients-collection"],"applicability":"future-glass","replacementGuidance":"Supplementary workspace preview. Review each complete card separately under Clients cards.","gallery":false,"composition":{"page":"/agent/clients","consumer":"app/agent/clients/page.tsx","renderedIn":"app/agent/clients/page.tsx","fixture":{"source":"app/dev/canonical/ClientsSpecimen.tsx","exportName":"ClientsSpecimen"}}},
  "agency-overview": {"source":"components/progression/FutureAgency.tsx","exportName":"FutureAgency","variants":["Overview","AgencySetup","AgencyPricing","AgencyRoster","AgencyBrand","Files"],"states":["Long exchange","No duration","At target","Established","New agency","Unconfigured pricing","Existing sales without pricing","Initial save fails","Setup pending","No sales","Flat","Tiered","Percentage","Tenure","Historical","Partial data","Zero fees","Independent","Removed","Missing logo","One person","Email studio","Refreshing","Save fails","Action fails","Loading","Unavailable"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["agency-identity","agency-launch","agency-setup","agency-exchange","agency-status","agency-recent","agency-contribution","client-exchange-instrument"],"applicability":"future-glass","replacementGuidance":"Supplementary workspace preview. Review each complete card separately under Clients cards.","gallery":false,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/AgencySpecimen.tsx","exportName":"AgencySpecimen"}}},
  "agency-branding": {"source":"components/progression/AgencyBrand.tsx","exportName":"AgencyBrand","variants":["AgencyBrand","Branding studio"],"states":["Email studio","Standard studio","Missing logo","Independent","Save fails","Loading","Unavailable"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-email-brand","client-studio","shared-skeleton","neutral-card-empty"],"applicability":"future-glass","replacementGuidance":"Use the production AgencyBrand renderer. Review Branding studio at /dev/canonical#agency-branding.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "agency-branding-sender": {"source":"components/progression/AgencyBrand.tsx","exportName":"AgencyBrand","variants":["AgencyBrand","Sender identity"],"states":["Platform default","Agency default","Choose method","Address entry","Invalid address","Pending verification","Invalid link","Verification processing","Verification failed","Resend failure","Verified","Replacing sender","Domain entry","DNS generated","DNS collection","Provider selected","Provider unknown","Long DNS values","DNS ready","DNS pending","Partial DNS","DNS failure","Resumed domain","Activation required","Domain active","IT handoff","IT failure","IT submitted","Missing branding","Long address","Read only","Restricted","Expired session","Loading","DNS loading","Refreshing","Partial information","Unavailable"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-sender"],"applicability":"future-glass","replacementGuidance":"Review Sender identity at /dev/canonical#agency-branding-sender.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "agency-sender-journey": {"source":"components/progression/AgencyBrand.tsx","exportName":"AgencyBrand","variants":["AgencyBrand","Interactive sender setup"],"states":["Start setup"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-sender"],"applicability":"future-glass","replacementGuidance":"Review Interactive sender setup at /dev/canonical#agency-sender-journey.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "shared-dns-record": {"source":"components/progression/SenderDNS.tsx","exportName":"DnsRecord","variants":["DnsRecord","DNS record and copy controls"],"states":["CNAME","MX","Long host"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-action-buttons"],"applicability":"future-glass","replacementGuidance":"Review DNS record and copy controls at /dev/canonical#shared-dns-record.","gallery":true},
  "shared-sender-art": {"source":"components/progression/SenderArt.tsx","exportName":"SenderArt","variants":["SenderArt","Sender setup illustrations"],"states":["Inbox","Domain","Checking","Confirmed","Handoff"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":[],"applicability":"future-glass","replacementGuidance":"Review Sender setup illustrations at /dev/canonical#shared-sender-art.","gallery":true},
  "shared-sender-confirmation": {"source":"components/progression/SenderPanels.tsx","exportName":"SenderConfirmation","variants":["SenderConfirmation","Confirmed sender"],"states":["Verified","Domain active"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":[],"applicability":"future-glass","replacementGuidance":"Review Confirmed sender at /dev/canonical#shared-sender-confirmation.","gallery":true},
  "shared-sender-preview": {"source":"components/progression/SenderPanels.tsx","exportName":"SenderEnvelope","variants":["SenderEnvelope","Sending identity preview"],"states":["Platform default","Verified","Long address","Partial information"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-action-buttons"],"applicability":"future-glass","replacementGuidance":"Review Sending identity preview at /dev/canonical#shared-sender-preview.","gallery":true},
  "shared-current-sender": {"source":"components/progression/SenderPanels.tsx","exportName":"CurrentSender","variants":["CurrentSender","Compact current sender"],"states":["Collapsed","Expanded","Partial information"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-sender-preview"],"applicability":"future-glass","replacementGuidance":"Review Compact current sender at /dev/canonical#shared-current-sender.","gallery":true},
  "shared-sender-paths": {"source":"components/progression/SenderPanels.tsx","exportName":"SenderPaths","variants":["SenderPaths","Sending setup pathways"],"states":["Choose method","Disabled"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-sender-art","shared-action-buttons"],"applicability":"future-glass","replacementGuidance":"Review Sending setup pathways at /dev/canonical#shared-sender-paths.","gallery":true},
  "shared-verify-address": {"source":"components/progression/SenderPanels.tsx","exportName":"VerificationWalkthrough","variants":["VerificationWalkthrough","Email verification walkthrough"],"states":["Pending verification","Invalid link","Verification processing"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-floating-label-input","shared-action-buttons","shared-popover"],"applicability":"future-glass","replacementGuidance":"Review Email verification walkthrough at /dev/canonical#shared-verify-address.","gallery":true},
  "shared-dns-navigator": {"source":"components/progression/SenderDNS.tsx","exportName":"RecordNavigator","variants":["RecordNavigator","DNS record navigator"],"states":["Guided","View all","Long DNS values"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-dns-record","shared-dns-collection","shared-action-buttons"],"applicability":"future-glass","replacementGuidance":"Review DNS record navigator at /dev/canonical#shared-dns-navigator.","gallery":true},
  "shared-dns-collection": {"source":"components/progression/SenderDNS.tsx","exportName":"RecordCollection","variants":["RecordCollection","Sending record collection"],"states":["DNS generated","Long DNS values"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-dns-record"],"applicability":"future-glass","replacementGuidance":"Review Sending record collection at /dev/canonical#shared-dns-collection.","gallery":true},
  "shared-dns-result": {"source":"components/progression/SenderDNS.tsx","exportName":"VerificationResult","variants":["VerificationResult","Domain verification result"],"states":["DNS ready","DNS pending","Partial DNS","DNS failure","Domain active","Checking"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-sender-art","shared-action-buttons"],"applicability":"future-glass","replacementGuidance":"Review Domain verification result at /dev/canonical#shared-dns-result.","gallery":true},
  "shared-dns-provider": {"source":"components/progression/SenderDNS.tsx","exportName":"ProviderGuide","variants":["ProviderGuide","DNS provider guidance"],"states":["Choose provider","Provider selected","Provider unknown"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-action-buttons"],"applicability":"future-glass","replacementGuidance":"Review DNS provider guidance at /dev/canonical#shared-dns-provider.","gallery":true},
  "shared-dns-handoff": {"source":"components/progression/SenderDNS.tsx","exportName":"ITInstructions","variants":["ITInstructions","IT instructions"],"states":["IT handoff","IT failure","IT submitted"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["shared-sender-art","shared-floating-label-input","shared-action-buttons","shared-popover"],"applicability":"future-glass","replacementGuidance":"Review IT instructions at /dev/canonical#shared-dns-handoff.","gallery":true},
  "agency-branding-replies": {"source":"components/progression/AgencyBrand.tsx","exportName":"AgencyBrand","variants":["AgencyBrand","Incoming replies","connect","disconnect"],"states":["Choose provider","App password","Connected","First sync","Reconnect","Invalid credentials","Admin approval","Check failed","Disconnect","Restricted","Loading","Unavailable"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-replies","shared-skeleton","neutral-card-empty"],"applicability":"future-glass","replacementGuidance":"Use the production AgencyBrand renderer. Review Incoming replies at /dev/canonical#agency-branding-replies.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "agency-branding-signature": {"source":"components/progression/AgencyBrand.tsx","exportName":"AgencyBrand","variants":["AgencyBrand","Signature configuration"],"states":["Basic","Signature image","Custom","Missing signature","Save fails","Loading","Unavailable"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-signature","shared-skeleton","neutral-card-empty"],"applicability":"future-glass","replacementGuidance":"Use the production AgencyBrand renderer. Review Signature configuration at /dev/canonical#agency-branding-signature.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "agency-reports": {"source":"components/progression/FutureAgency.tsx","exportName":"Reports","variants":["Reports","Client reports","weekly","monthly","custom"],"states":["Not yet available","Reporting concept","Missing logo"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-glass-tabs","shared-action-buttons"],"applicability":"future-glass","replacementGuidance":"Use the production Reports renderer. Review Client reports at /dev/canonical#agency-reports.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "agency-fees": {"source":"components/progression/FutureAgency.tsx","exportName":"FutureAgency","variants":["Fees & invoices"],"states":["Flat","Tiered","Percentage","Tenure","Unconfigured pricing","Initial save fails","Save fails","Historical","Partial data","Zero fees","Unknown terms","Invoice ready","Invoice loading","Invoice unavailable","Invoice sent","Invoice failure","Missing recipient","Missing completion date","Nothing to invoice","Restricted financial access","Loading","Unavailable"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["agency-ledger","agency-pricing","client-rate-card","agency-invoice","agency-history","agency-identity"],"applicability":"future-glass","replacementGuidance":"Supplementary workspace preview. Review each complete card separately under Clients cards.","gallery":false,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/AgencySpecimen.tsx","exportName":"AgencySpecimen"}}},
  "agency-settings": {"source":"components/progression/FutureAgency.tsx","exportName":"FutureAgency","variants":["Agency settings"],"states":["Established","Setup pending","Independent","Removed","Action fails"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["agency-main","agency-colleagues","agency-invite","agency-removed-people","agency-branding","agency-branding-sender","agency-branding-replies","agency-branding-signature","agency-login","agency-relationship","client-settings-directory","agency-identity"],"applicability":"future-glass","replacementGuidance":"Supplementary workspace preview. Review each complete card separately under Clients cards.","gallery":false,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/AgencySpecimen.tsx","exportName":"AgencySpecimen"}}},
  "agency-sales": {"source":"components/progression/AgencySales.tsx","exportName":"AgencySales","variants":["AgencySales","Property collection","filter","sort","search","no matches","compact"],"states":["Established","One sale","Large portfolio","Card required","Plan paused","Unknown terms","Unconfigured pricing","No sales","Existing sales without pricing","Active only","Historical","Partial data","Zero fees","Missing information","Removed","Restricted financial access","Loading","Unavailable"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["client-properties","shared-skeleton","shared-popover","shared-action-buttons","neutral-card-empty","shared-animated-number"],"applicability":"future-glass","replacementGuidance":"Use the production AgencySales renderer. Review Property collection at /dev/canonical#agency-sales.","gallery":true,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/ClientCardSpecimen.tsx","exportName":"ClientCardSpecimen"}}},
  "agency-sales-compact": {"source":"components/progression/FutureAgency.tsx","exportName":"FutureAgency","variants":["Sales","AgencySales","FilesIdentity"],"states":["Large portfolio","Card required","Plan paused","Unknown terms","Unconfigured pricing","No sales","Existing sales without pricing","Active only","Historical","Partial data","Zero fees","Missing information","Missing recipient","Removed","Refreshing","Loading","Unavailable"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["agency-identity","agency-sales"],"applicability":"future-glass","replacementGuidance":"Supplementary workspace preview. Review each complete card separately under Clients cards.","gallery":false,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/AgencySpecimen.tsx","exportName":"AgencySpecimen"}}},
  "agency-people": {"source":"components/progression/FutureAgency.tsx","exportName":"FutureAgency","variants":["People","AgencyPricing","AgencyRoster","AgencyBrand","Files"],"states":["Established","New agency","Setup pending","No sales","Flat","Tiered","Percentage","Tenure","Historical","Partial data","Zero fees","Independent","Removed","Missing logo","One person","Email studio","Refreshing","Save fails","Action fails","Loading","Unavailable"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["agency-identity","client-settings-directory","agency-main","agency-colleagues","agency-invite","agency-removed-people"],"applicability":"future-glass","replacementGuidance":"Supplementary workspace preview. Review each complete card separately under Clients cards.","gallery":false,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/AgencySpecimen.tsx","exportName":"AgencySpecimen"}}},
  "agency-access": {"source":"components/progression/FutureAgency.tsx","exportName":"FutureAgency","variants":["Access","AgencyPricing","AgencyRoster","AgencyBrand","Files"],"states":["Established","New agency","Setup pending","No sales","Flat","Tiered","Percentage","Tenure","Historical","Partial data","Zero fees","Independent","Removed","Missing logo","One person","Email studio","Refreshing","Save fails","Action fails","Loading","Unavailable"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":["agency-identity","client-settings-directory","agency-login","agency-relationship"],"applicability":"future-glass","replacementGuidance":"Supplementary workspace preview. Review each complete card separately under Clients cards.","gallery":false,"composition":{"page":"/agent/clients/[agencyId]","consumer":"app/agent/clients/[agencyId]/page.tsx","renderedIn":"app/agent/clients/[agencyId]/page.tsx","fixture":{"source":"app/dev/canonical/AgencySpecimen.tsx","exportName":"AgencySpecimen"}}},
  "automation-information": {"source": "components/agent/AutomationInformation.tsx", "exportName": "AutomationInformation", "variants": ["When this sends", "Sender details"], "states": ["agency", "progression business", "configured", "unconfigured", "hover", "pinned", "keyboard", "mobile"], "ruleIds": ["contract.components","contract.interaction","contract.motion"], "dependencies": ["shared-popover","shared-action-buttons"], "applicability": "future-glass", "replacementGuidance": "Use the shared welcome timing and sender compositions inside Popover. A plain tooltip cannot express cadence, handover and sender protections.", "gallery": true},
  "sale-intake": {source:"components/add-sale/SaleEntry.jsx",exportName:"SaleEntry",variants:["First sale","New sale","Handover","Client sale"],states:["Memo","Manual","Chain","Draft","Review","Confirm","Recovery"],ruleIds:["contract.components","contract.interaction","contract.motion"],dependencies:["shared-future-glass-switch","shared-action-buttons"],applicability:"future-glass",replacementGuidance:"Open Canonical → Add sale to run the full composition with in-memory drafts and no external writes.",gallery:false},
  "welcome-journey": {source:"components/welcome/WelcomeFrame.tsx",exportName:"WelcomeFrame",variants:["Agency","Independent progression","Invited team","Managed agency","Help replay"],states:["Introduction","Agency email","Progression email","Deadline to Hub","Choices","Email timing","Personal test preview","Exchange","First sale","Client setup","Hub","Deferred"],ruleIds:["contract.components","contract.interaction","contract.motion"],dependencies:["shared-future-glass-switch","shared-action-buttons"],applicability:"future-glass",replacementGuidance:"Use Welcome to review sender identity, deadline, alert and handover in both themes. Keep replay in Help and review controls in Canonical.",gallery:false},
  "welcome-automations": {"source": "components/agent/WelcomeAutomations.tsx", "exportName": "WelcomeAutomations", "variants": ["Agency", "Progression business", "Mobile"], "states": ["all", "partial", "none", "no branding", "sending", "success", "failure", "loading", "unavailable", "sender details", "timing details"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["shared-future-glass-switch","shared-action-buttons","automation-information","shared-popover"], "applicability": "future-glass", "replacementGuidance": "Use the shared welcome step for eligible directors and business owners.", "gallery": true},
  "automation-email-row": {"source": "components/automated-emails/OutboxView.tsx", "exportName": "ScheduledEmailRow", "variants": ["Future Glass Automated emails"], "states": ["queued", "past due", "conditional", "delivered", "deferred", "bounced", "blocked", "errored", "undated"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse ScheduledEmailRow in the Automated emails workspace.", "gallery": true},
  "automation-email-inspection": {"source": "components/automated-emails/EmailDetailDrawer.tsx", "exportName": "EmailDetailDrawer", "variants": ["Future Glass Automated emails"], "states": ["recorded email", "read-only fixture"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse EmailDetailDrawer in the Automated emails workspace.", "gallery": true},
  "automation-card-status": {"source": "components/automated-emails/FutureGlassAutomation.tsx", "exportName": "AutomationStatus", "variants": ["Future Glass Automated emails"], "states": ["completed", "before run", "started", "failed", "paused", "empty", "loading", "unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse AutomationStatus in the Automated emails workspace.", "gallery": true, "composition": {"page": "/agent/automated-emails", "consumer": "app/agent/automated-emails/page.tsx", "renderedIn": "components/automated-emails/FutureGlassAutomation.tsx", "fixture": {"source": "app/dev/components/align/library/AutomationSpecimen.tsx", "exportName": "AutomationCompositionSpecimen"}}},
  "automation-card-upcoming": {"source": "components/automated-emails/FutureGlassAutomation.tsx", "exportName": "AutomationSchedule", "variants": ["Future Glass Automated emails"], "states": ["populated", "empty", "loading", "unavailable", "paused", "partial", "configured run disclosure"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["automation-configured-runs"], "applicability": "future-glass", "replacementGuidance": "Reuse AutomationSchedule in the Automated emails workspace.", "gallery": true, "composition": {"page": "/agent/automated-emails", "consumer": "app/agent/automated-emails/page.tsx", "renderedIn": "components/automated-emails/FutureGlassAutomation.tsx", "fixture": {"source": "app/dev/components/align/library/AutomationSpecimen.tsx", "exportName": "AutomationCompositionSpecimen"}}},
  "automation-card-attention": {"source": "components/automated-emails/FutureGlassAutomation.tsx", "exportName": "AutomationAttention", "variants": ["Future Glass Automated emails"], "states": ["populated", "empty", "loading", "unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse AutomationAttention in the Automated emails workspace.", "gallery": true, "composition": {"page": "/agent/automated-emails", "consumer": "app/agent/automated-emails/page.tsx", "renderedIn": "components/automated-emails/FutureGlassAutomation.tsx", "fixture": {"source": "app/dev/components/align/library/AutomationSpecimen.tsx", "exportName": "AutomationCompositionSpecimen"}}},
  "automation-card-sales": {"source": "components/automated-emails/FutureGlassSales.tsx", "exportName": "FutureGlassSales", "variants": ["Future Glass Automated emails"], "states": ["populated", "empty", "loading", "unavailable", "paused"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse FutureGlassSales in the Automated emails workspace.", "gallery": true, "composition": {"page": "/agent/automated-emails", "consumer": "app/agent/automated-emails/page.tsx", "renderedIn": "app/agent/automated-emails/AutomatedEmailsListView.tsx", "fixture": {"source": "app/dev/components/align/library/AutomationSpecimen.tsx", "exportName": "AutomationCompositionSpecimen"}}},
  "automation-card-dispatch": {"source": "components/automated-emails/OutboxView.tsx", "exportName": "EmailDateCollection", "variants": ["Future Glass Automated emails"], "states": ["populated", "many", "filtered", "empty", "loading", "unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["automation-email-row"], "applicability": "future-glass", "replacementGuidance": "Reuse EmailDateCollection in the Automated emails workspace.", "gallery": true, "composition": {"page": "/agent/automated-emails", "consumer": "app/agent/automated-emails/page.tsx", "renderedIn": "components/automated-emails/OutboxView.tsx", "fixture": {"source": "app/dev/components/align/library/AutomationSpecimen.tsx", "exportName": "AutomationCompositionSpecimen"}}},
  "automation-card-estimates": {"source": "components/automated-emails/OutboxView.tsx", "exportName": "AutomationEmailSchedule", "variants": ["Future Glass Automated emails"], "states": ["populated", "many", "filtered", "empty", "loading", "unavailable", "conditional", "partial"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["automation-email-row"], "applicability": "future-glass", "replacementGuidance": "Reuse AutomationEmailSchedule in the Automated emails workspace.", "gallery": true, "composition": {"page": "/agent/automated-emails", "consumer": "app/agent/automated-emails/page.tsx", "renderedIn": "components/automated-emails/OutboxView.tsx", "fixture": {"source": "app/dev/components/align/library/AutomationSpecimen.tsx", "exportName": "AutomationCompositionSpecimen"}}},
  "automation-card-past": {"source": "components/automated-emails/OutboxView.tsx", "exportName": "EmailDateCollection", "variants": ["Future Glass Automated emails"], "states": ["populated", "many", "filtered", "empty", "loading", "unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["automation-email-row"], "applicability": "future-glass", "replacementGuidance": "Reuse EmailDateCollection in the Automated emails workspace.", "gallery": true, "composition": {"page": "/agent/automated-emails", "consumer": "app/agent/automated-emails/page.tsx", "renderedIn": "components/automated-emails/OutboxView.tsx", "fixture": {"source": "app/dev/components/align/library/AutomationSpecimen.tsx", "exportName": "AutomationCompositionSpecimen"}}},
  "automation-card-undated": {"source": "components/automated-emails/OutboxView.tsx", "exportName": "EmailDateCollection", "variants": ["Future Glass Automated emails"], "states": ["populated", "many", "filtered", "empty", "loading", "unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["automation-email-row"], "applicability": "future-glass", "replacementGuidance": "Reuse EmailDateCollection in the Automated emails workspace.", "gallery": true, "composition": {"page": "/agent/automated-emails", "consumer": "app/agent/automated-emails/page.tsx", "renderedIn": "components/automated-emails/OutboxView.tsx", "fixture": {"source": "app/dev/components/align/library/AutomationSpecimen.tsx", "exportName": "AutomationCompositionSpecimen"}}},
  "automation-card-sent": {"source": "components/automated-emails/OutboxView.tsx", "exportName": "EmailDateCollection", "variants": ["Future Glass Automated emails"], "states": ["populated", "many", "filtered", "empty", "loading", "unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["automation-email-row"], "applicability": "future-glass", "replacementGuidance": "Reuse EmailDateCollection in the Automated emails workspace.", "gallery": true, "composition": {"page": "/agent/automated-emails", "consumer": "app/agent/automated-emails/page.tsx", "renderedIn": "components/automated-emails/OutboxView.tsx", "fixture": {"source": "app/dev/components/align/library/AutomationSpecimen.tsx", "exportName": "AutomationCompositionSpecimen"}}},
  "automation-card-history": {"source": "components/automated-emails/OutboxView.tsx", "exportName": "EmailDateCollection", "variants": ["Future Glass Automated emails"], "states": ["populated", "many", "filtered", "empty", "loading", "unavailable", "delivered"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["automation-email-row"], "applicability": "future-glass", "replacementGuidance": "Reuse EmailDateCollection in the Automated emails workspace.", "gallery": true, "composition": {"page": "/agent/automated-emails", "consumer": "app/agent/automated-emails/page.tsx", "renderedIn": "app/agent/automated-emails/AutomatedEmailsListView.tsx", "fixture": {"source": "app/dev/components/align/library/AutomationSpecimen.tsx", "exportName": "AutomationCompositionSpecimen"}}},
  "automation-card-problems": {"source": "components/automated-emails/NeedsAttentionPanel.tsx", "exportName": "AutomationIssues", "variants": ["Future Glass Automated emails"], "states": ["populated", "empty", "loading", "unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse AutomationIssues in the Automated emails workspace.", "gallery": true, "composition": {"page": "/agent/automated-emails", "consumer": "app/agent/automated-emails/page.tsx", "renderedIn": "app/agent/automated-emails/AutomatedEmailsListView.tsx", "fixture": {"source": "app/dev/components/align/library/AutomationSpecimen.tsx", "exportName": "AutomationCompositionSpecimen"}}},
  "automation-card-delivery": {"source": "components/automated-emails/OutboxView.tsx", "exportName": "EmailDateCollection", "variants": ["Future Glass Automated emails"], "states": ["populated", "many", "filtered", "empty", "loading", "unavailable", "bounced", "blocked", "deferred", "errored"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["automation-email-row"], "applicability": "future-glass", "replacementGuidance": "Reuse EmailDateCollection in the Automated emails workspace.", "gallery": true, "composition": {"page": "/agent/automated-emails", "consumer": "app/agent/automated-emails/page.tsx", "renderedIn": "app/agent/automated-emails/AutomatedEmailsListView.tsx", "fixture": {"source": "app/dev/components/align/library/AutomationSpecimen.tsx", "exportName": "AutomationCompositionSpecimen"}}},
  "automation-card-activity": {"source": "components/automated-emails/FutureGlassAutomation.tsx", "exportName": "AutomationActivity", "variants": ["Future Glass Automated emails"], "states": ["populated", "empty", "loading", "unavailable", "reporting period"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse AutomationActivity in the Automated emails workspace.", "gallery": true, "composition": {"page": "/agent/automated-emails", "consumer": "app/agent/automated-emails/page.tsx", "renderedIn": "components/automated-emails/FutureGlassAutomation.tsx", "fixture": {"source": "app/dev/components/align/library/AutomationSpecimen.tsx", "exportName": "AutomationCompositionSpecimen"}}},
  "automation-card-coverage": {"source": "components/automated-emails/FutureGlassAutomation.tsx", "exportName": "AutomationCoverageCard", "variants": ["Future Glass Automated emails"], "states": ["populated", "empty", "loading", "unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse AutomationCoverageCard in the Automated emails workspace.", "gallery": true, "composition": {"page": "/agent/automated-emails", "consumer": "app/agent/automated-emails/page.tsx", "renderedIn": "components/automated-emails/FutureGlassAutomation.tsx", "fixture": {"source": "app/dev/components/align/library/AutomationSpecimen.tsx", "exportName": "AutomationCompositionSpecimen"}}},
  "automation-card-files": {"source": "components/automated-emails/FilesView.tsx", "exportName": "FilesView", "variants": ["Future Glass Automated emails"], "states": ["populated", "empty", "loading", "unavailable", "paused"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse FilesView in the Automated emails workspace.", "gallery": true, "composition": {"page": "/agent/automated-emails", "consumer": "app/agent/automated-emails/page.tsx", "renderedIn": "app/agent/automated-emails/AutomatedEmailsListView.tsx", "fixture": {"source": "app/dev/components/align/library/AutomationSpecimen.tsx", "exportName": "AutomationCompositionSpecimen"}}},
  "automation-card-performance": {"source": "components/automated-emails/ChasePerformanceView.tsx", "exportName": "ChasePerformanceView", "variants": ["Future Glass Automated emails"], "states": ["populated", "empty", "loading", "unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse ChasePerformanceView in the Automated emails workspace.", "gallery": true, "composition": {"page": "/agent/automated-emails", "consumer": "app/agent/automated-emails/page.tsx", "renderedIn": "app/agent/automated-emails/AutomatedEmailsListView.tsx", "fixture": {"source": "app/dev/components/align/library/AutomationSpecimen.tsx", "exportName": "AutomationCompositionSpecimen"}}},
  "automation-card-health": {"source": "components/automated-emails/EmailHealthView.tsx", "exportName": "EmailHealthView", "variants": ["Future Glass Automated emails"], "states": ["populated", "empty", "loading", "unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse EmailHealthView in the Automated emails workspace.", "gallery": true, "composition": {"page": "/agent/automated-emails", "consumer": "app/agent/automated-emails/page.tsx", "renderedIn": "app/agent/automated-emails/AutomatedEmailsListView.tsx", "fixture": {"source": "app/dev/components/align/library/AutomationSpecimen.tsx", "exportName": "AutomationCompositionSpecimen"}}},
  "updates-date-disclosure": {"source": "components/comms/UpdatesWorkspace.tsx", "exportName": "UpdatesDayDisclosure", "variants": ["Future Glass Updates", "Automated emails", "Chains"], "states": ["expanded", "collapsed", "event count"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["shared-animated-number", "automation-configured-runs", "chain-structure"], "applicability": "future-glass", "replacementGuidance": "Reuse UpdatesDayDisclosure for Updates.", "gallery": true},
  "updates-grouping-tabs": {"source": "components/comms/UpdatesWorkspace.tsx", "exportName": "UpdatesGroupingTabs", "variants": ["Future Glass Updates"], "states": ["by time", "by property"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse UpdatesGroupingTabs for Updates.", "gallery": false},
  "updates-filter-panel": {"source": "components/comms/UpdatesWorkspace.tsx", "exportName": "UpdatesFilterPanel", "variants": ["Future Glass Updates"], "states": ["desktop rail", "compact popover", "update type", "people", "sale side", "stage", "applied filters"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["files-filter-menu"], "applicability": "future-glass", "replacementGuidance": "Reuse UpdatesFilterPanel for Updates.", "gallery": false},
  "updates-activity-event": {"source": "components/comms/UpdatesWorkspace.tsx", "exportName": "UpdateEvent", "variants": ["Future Glass Updates"], "states": ["milestone", "price", "note", "reply", "document", "alert"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["contact-avatar"], "applicability": "future-glass", "replacementGuidance": "Reuse UpdateEvent for Updates.", "gallery": false},
  "updates-card-property": {"source": "components/comms/UpdatesWorkspace.tsx", "exportName": "UpdatesPropertyCard", "variants": ["Future Glass Updates"], "states": ["mixed activity", "single event", "all event types", "progress details", "missing progression", "compact", "empty feed", "loading", "feed unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["updates-activity-event", "updates-date-disclosure"], "applicability": "future-glass", "replacementGuidance": "Reuse UpdatesPropertyCard for Updates.", "gallery": true, "composition": {"page": "/agent/comms", "consumer": "app/agent/comms/page.tsx", "renderedIn": "components/comms/UpdatesWorkspace.tsx", "fixture": {"source": "app/dev/canonical/UpdatesCardSpecimens.tsx", "exportName": "UpdatesPropertyCardSpecimen"}}},
  "todo-collections-menu": {"source": "components/todos/FutureGlassTodo.tsx", "exportName": "TaskCollectionsMenu", "variants": ["Future Glass To-Do"], "states": ["open", "closed", "selected collection", "reviews count"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["collection-choice-menu"], "applicability": "future-glass", "replacementGuidance": "Reuse TaskCollectionsMenu for this To-Do context.", "gallery": true},
  "todo-progress-meter": {"source": "components/todos/FutureGlassTodo.tsx", "exportName": "TaskProgressMeter", "variants": ["Future Glass To-Do"], "states": ["not started", "in progress", "complete"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["shared-animated-number"], "applicability": "future-glass", "replacementGuidance": "Reuse TaskProgressMeter for this To-Do context.", "gallery": true},
  "todo-view-tabs": {"source": "components/todos/FutureGlassTodo.tsx", "exportName": "TaskViewTabs", "variants": ["Future Glass To-Do"], "states": ["today", "inbox", "upcoming", "all tasks"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse TaskViewTabs for this To-Do context.", "gallery": false},
  "todo-task-filter": {"source": "components/todos/FutureGlassTodo.tsx", "exportName": "TaskFilterMenu", "variants": ["Future Glass To-Do"], "states": ["all", "mine", "team", "property"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["files-filter-menu"], "applicability": "future-glass", "replacementGuidance": "Reuse TaskFilterMenu for this To-Do context.", "gallery": false},
  "todo-task-schedule": {"source": "components/todos/TaskScheduleMenu.tsx", "exportName": "TaskScheduleMenu", "variants": ["Future Glass To-Do"], "states": ["quick dates", "date picker", "overdue", "pending", "no date"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["shared-popover", "shared-date-field"], "applicability": "future-glass", "replacementGuidance": "Reuse TaskScheduleMenu for this To-Do context.", "gallery": false},
  "todo-activity": {"source": "components/todos/FutureGlassTodo.tsx", "exportName": "TaskActivity", "variants": ["Future Glass To-Do"], "states": ["created", "progress update", "completed"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse TaskActivity for this To-Do context.", "gallery": false},
  "todo-card-progress": {"source": "components/todos/FutureGlassTodo.tsx", "exportName": "TaskDailyProgress", "variants": ["Future Glass To-Do"], "states": ["not started", "in progress", "complete", "no schedule", "loading", "unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["todo-progress-meter"], "applicability": "future-glass", "replacementGuidance": "Reuse TaskDailyProgress for this To-Do context.", "gallery": true, "composition": {"page": "/agent/to-do", "consumer": "app/agent/to-do/page.tsx", "renderedIn": "components/todos/FutureGlassTodo.tsx", "fixture": {"source": "app/dev/canonical/TodoCardSpecimens.tsx", "exportName": "TodoProgressCardSpecimen"}}},
  "todo-card-collection": {"source": "components/todos/FutureGlassTodo.tsx", "exportName": "TaskCollectionGroup", "variants": ["Future Glass To-Do"], "states": ["today", "inbox", "upcoming", "all tasks", "requests", "completed", "one", "many", "empty", "filtered empty", "loading", "unavailable", "failed save"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["todo-task-schedule", "todo-task-filter", "todo-view-tabs", "reminders-search-field"], "applicability": "future-glass", "replacementGuidance": "Reuse TaskCollectionGroup for this To-Do context.", "gallery": true, "composition": {"page": "/agent/to-do", "consumer": "app/agent/to-do/page.tsx", "renderedIn": "components/todos/FutureGlassTodo.tsx", "fixture": {"source": "app/dev/canonical/TodoCardSpecimens.tsx", "exportName": "TodoTaskCollectionCardSpecimen"}}},
  "todo-card-upcoming": {"source": "components/todos/FutureGlassTodo.tsx", "exportName": "TaskUpcoming", "variants": ["Future Glass To-Do"], "states": ["populated", "one task", "empty", "loading", "unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["calendar-date-tile"], "applicability": "future-glass", "replacementGuidance": "Reuse TaskUpcoming for this To-Do context.", "gallery": true, "composition": {"page": "/agent/to-do", "consumer": "app/agent/to-do/page.tsx", "renderedIn": "components/todos/FutureGlassTodo.tsx", "fixture": {"source": "app/dev/canonical/TodoCardSpecimens.tsx", "exportName": "TodoUpcomingCardSpecimen"}}},
  "todo-card-requests": {"source": "components/todos/FutureGlassTodo.tsx", "exportName": "TaskRequests", "variants": ["Future Glass To-Do"], "states": ["populated", "one task", "empty", "loading", "unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse TaskRequests for this To-Do context.", "gallery": true, "composition": {"page": "/agent/to-do", "consumer": "app/agent/to-do/page.tsx", "renderedIn": "components/todos/FutureGlassTodo.tsx", "fixture": {"source": "app/dev/canonical/TodoCardSpecimens.tsx", "exportName": "TodoRequestsCardSpecimen"}}},
  "todo-card-reviews": {"source": "components/agent/ReviewsSection.tsx", "exportName": "ReviewsSection", "variants": ["Future Glass To-Do"], "states": ["manual", "hold", "completed", "empty", "loading", "unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse ReviewsSection for this To-Do context.", "gallery": true, "composition": {"page": "/agent/to-do", "consumer": "app/agent/to-do/page.tsx", "renderedIn": "app/agent/to-do/page.tsx", "fixture": {"source": "app/dev/todo-next/TodoSpecimen.tsx", "exportName": "TodoReviewsSpecimen"}}},
  "sortable-heading": {"source": "components/ui/SortableHeading.tsx", "exportName": "SortableHeading", "variants": ["Future Glass tables"], "states": ["neutral", "hover", "focus", "ascending", "descending", "touch"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Use SortableHeading for Future Glass sortable columns. Reserve the rotating chevron and keep hover text-only. CollectionSortMenu remains the compact menu.", "gallery": true},
  "completion-summary-filters": {"source": "components/completions/FutureGlassCompletions.tsx", "exportName": "CompletionSummaryFilters", "variants": ["Future Glass Completions"], "states": ["all active", "today", "overdue", "zero"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse CompletionSummaryFilters in the Completions context.", "gallery": false},
  "completion-tabs": {"source": "components/completions/FutureGlassCompletions.tsx", "exportName": "CompletionTabs", "variants": ["Future Glass Completions"], "states": ["active", "completed", "counts"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse CompletionTabs in the Completions context.", "gallery": false},
  "completion-filter-menu": {"source": "components/completions/FutureGlassCompletions.tsx", "exportName": "CompletionFilterMenu", "variants": ["Future Glass Completions"], "states": ["none", "applied count", "clear", "agency and progressor options"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["files-filter-menu"], "applicability": "future-glass", "replacementGuidance": "Reuse CompletionFilterMenu in the Completions context.", "gallery": false},
  "completion-sort-menu": {"source": "components/completions/FutureGlassCompletions.tsx", "exportName": "CompletionSortMenu", "variants": ["Future Glass Completions"], "states": ["active options", "completed options", "ascending", "descending"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["enquiry-sort"], "applicability": "future-glass", "replacementGuidance": "Reuse CompletionSortMenu in the Completions context.", "gallery": false},
  "completion-schedule-board": {"source": "components/completions/FutureGlassCompletions.tsx", "exportName": "CompletionScheduleBoard", "variants": ["Charcoal scheduling board", "Full month"], "states": ["overdue", "today", "upcoming", "selected", "paged", "month navigation", "undated"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Show counts for recorded dates only. CalendarDateTile shows one day and SummaryFilters groups totals, neither handles sparse date navigation.", "gallery": false},
  "completion-card-schedule": {"source": "components/completions/FutureGlassCompletions.tsx", "exportName": "CompletionSchedule", "variants": ["Future Glass Completions"], "states": ["completing today", "overdue", "all overdue", "single date", "partial prices", "upcoming", "no future dates", "missing dates", "busy schedule", "partial fees", "rates unavailable", "progression business", "empty", "loading", "unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["completion-summary-filters", "completion-schedule-board"], "applicability": "future-glass", "replacementGuidance": "Reuse CompletionSchedule in the Completions context.", "gallery": true, "composition": {"page": "/agent/completions", "consumer": "app/agent/completions/page.tsx", "renderedIn": "components/completions/FutureGlassCompletions.tsx", "fixture": {"source": "app/dev/canonical/CompletionCardSpecimens.tsx", "exportName": "CompletionScheduleCardSpecimen"}}},
  "completion-card-today": {"source": "components/completions/CompletingTodayCard.tsx", "exportName": "CompletingTodayCard", "variants": ["Future Glass same-day actions"], "states": ["funds available", "funds sent", "funds not confirmed", "confirm closes outstanding steps", "keys released", "solicitors missing", "multiple files"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse CompletingTodayCard for the same-day completion checks and the inline complete-confirmation.", "gallery": true, "composition": {"page": "/agent/completions", "consumer": "components/completions/CompletionsWorkspace.tsx", "renderedIn": "components/completions/CompletionsWorkspace.tsx", "fixture": {"source": "app/dev/canonical/CompletionCardSpecimens.tsx", "exportName": "CompletionTodayCardSpecimen"}}},
  "graduated-gauge": {"source": "components/completions/FutureGlassCompletions.tsx", "exportName": "GraduatedGauge", "variants": ["Graduated semicircle"], "states": ["zero", "partial", "100 percent", "reduced motion"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Use for recorded percentages requiring exact per-cent graduation and a moving indicator. An unmarked ring cannot show these increments. Render missing data separately.", "gallery": false},
  "completion-card-performance": {"source": "components/completions/FutureGlassCompletions.tsx", "exportName": "CompletionPerformance", "variants": ["Forest achievement surface", "Target", "Trend"], "states": ["populated", "lower attainment", "genuine zero", "100% target", "single sale", "same day", "partial prices", "missing prices", "restricted value", "insufficient history", "partial data", "no recent completions", "empty", "loading", "unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["graduated-gauge"], "applicability": "future-glass", "replacementGuidance": "Reuse CompletionPerformance in the Completions context.", "gallery": true, "composition": {"page": "/agent/completions", "consumer": "app/agent/completions/page.tsx", "renderedIn": "components/completions/FutureGlassCompletions.tsx", "fixture": {"source": "app/dev/canonical/CompletionCardSpecimens.tsx", "exportName": "CompletionPerformanceCardSpecimen"}}},
  "completion-journey": {"source":"components/completions/FutureGlassCompletions.tsx","exportName":"CompletionJourney","variants":["Transaction timepiece"],"states":["completed","simultaneous","upcoming","overdue","missing dates","out of order","zero duration","loading","unavailable"],"ruleIds":["contract.components","contract.interaction"],"dependencies":[],"applicability":"future-glass","replacementGuidance":"Use the calendar-day scale for sale dates in floating and docked property details.","gallery":true,"composition":{"page":"/agent/completions","consumer":"components/completions/CompletionDetailPanel.tsx","renderedIn":"components/completions/CompletionDetailPanel.tsx","fixture":{"source":"app/dev/canonical/CompletionCardSpecimens.tsx","exportName":"CompletionJourneyCardSpecimen"}}},
  "completion-detail-panel": {"source":"components/completions/CompletionDetailPanel.tsx","exportName":"CompletionDetailPanel","variants":["Floating drawer","Mobile sheet","Docked property details"],"states":["active","completed","saving","failed"],"ruleIds":["contract.components","contract.interaction"],"dependencies":["completion-journey"],"applicability":"future-glass","replacementGuidance":"Use the same file actions and contacts in the dock and drawer.","gallery":false},
  "completion-card-collection": {"source": "components/completions/CompletionsWorkspace.tsx", "exportName": "CompletionsWorkspace", "variants": ["Full table","Docked details","Responsive rows"], "states": ["active", "completed", "estate agency", "progression business", "simultaneous", "add fee", "edit fee", "restricted", "drawer", "large collection", "empty", "filtered empty", "loading", "error", "pending and failed confirmation"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["completion-detail-panel", "sortable-heading", "completion-tabs", "completion-filter-menu", "completion-sort-menu", "reminders-search-field"], "applicability": "future-glass", "replacementGuidance": "Reuse CompletionsWorkspace in the Completions context.", "gallery": true, "composition": {"page": "/agent/completions", "consumer": "app/agent/completions/page.tsx", "renderedIn": "app/agent/completions/page.tsx", "fixture": {"source": "app/dev/completions-fg/CompletionsSpecimen.tsx", "exportName": "CompletionsSpecimen"}}},
  "enquiry-summary-filters": {
    source: "components/enquiries/EnquiriesTriageList.tsx",
    exportName: "EnquirySummaryFilters",
    variants: ["Future Glass", "Completions"],
    states: ["selected", "unselected", "needs checking", "zero count"],
    ruleIds: ["contract.components", "contract.interaction"],
    dependencies: ["completion-summary-filters"],
    applicability: "future-glass",
    replacementGuidance: "Use the enquiry status filters with the counts from the Enquiries workspace.",
    gallery: true,
  },
  "enquiry-sort": {"source": "components/ui/CollectionMenus.tsx", "exportName": "CollectionSortMenu", "variants": ["Enquiries", "All Files", "Completions", "Analytics", "Partners"], "states": ["closed", "open", "default", "active", "ascending", "descending", "disabled", "long collection"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["shared-popover", "collection-menu-trigger"], "applicability": "future-glass", "replacementGuidance": "Use CollectionSortMenu for Future Glass. Preserve each page’s options, defaults and direction semantics.", "gallery": true},
  "files-sort-menu": {
    source: "components/transactions/TransactionTable.tsx",
    exportName: "FilesSortMenu",
    variants: ["All Files toolbar"],
    states: ["open", "closed", "ascending", "descending", "collection-specific options"],
    ruleIds: ["contract.components", "contract.interaction"],
    dependencies: ["shared-popover", "shared-action-buttons"],
    applicability: "future-glass",
    replacementGuidance: "Use the real Files toolbar sort. Review it in the shared Sort menu gallery entry.",
    gallery: false,
  },
  "files-filter-menu": {
    source: "components/ui/CollectionMenus.tsx",
    exportName: "CollectionFilterMenu",
    variants: ["All Files", "Completions", "To-Do", "Updates", "Automated emails", "Chains"],
    states: ["closed", "open", "no filters", "applied count", "multiple selections", "clear"],
    ruleIds: ["contract.components", "contract.interaction"],
    dependencies: ["shared-popover", "collection-menu-trigger"],
    applicability: "future-glass",
    replacementGuidance: "Use the actual multi-select filter menu and preserve the context’s options and selection count.",
    gallery: true,
  },
  "enquiry-queue-rows": {"source": "components/enquiries/EnquiriesTriageList.tsx", "exportName": "PropertyQueueRows", "variants": ["Future Glass"], "states": ["selected", "unselected", "status variants", "long address"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse PropertyQueueRows for this Enquiries presentation.", "gallery": true},
  "enquiry-navigation": {"source": "components/enquiries/EnquiriesTriageList.tsx", "exportName": "EnquiryQueueNavigation", "variants": ["Future Glass"], "states": ["first", "middle", "last", "one property"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse EnquiryQueueNavigation for this Enquiries presentation.", "gallery": true},
  "enquiry-ownership": {"source": "components/enquiries/SolicitorOwnership.tsx", "exportName": "SolicitorOwnership", "variants": ["Future Glass"], "states": ["seller responsible", "buyer responsible", "missing contact", "busy"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["contact-avatar", "enquiry-contact"], "applicability": "future-glass", "replacementGuidance": "Reuse SolicitorOwnership for this Enquiries presentation.", "gallery": true},
  "enquiry-contact": {"source": "components/ui/ContactInfoPopover.tsx", "exportName": "ContactInfoPopover", "variants": ["Future Glass"], "states": ["closed", "open", "contact details"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["shared-popover", "contact-avatar"], "applicability": "future-glass", "replacementGuidance": "Reuse ContactInfoPopover for this Enquiries presentation.", "gallery": true},
  "enquiry-activity": {"source": "components/enquiries/EnquiriesTriageList.tsx", "exportName": "EnquiryActivity", "variants": ["Future Glass", "To-Do", "Updates"], "states": ["populated", "long history", "filtered empty", "opening event only", "loading", "unavailable", "retry", "email preview", "responsibility change"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["todo-activity", "updates-activity-event", "enquiry-email-preview", "role-avatar-fallbacks"], "applicability": "future-glass", "replacementGuidance": "Reuse EnquiryActivity for this Enquiries presentation.", "gallery": true},
  "enquiry-activity-toggle": {"source": "components/enquiries/EnquiriesTriageList.tsx", "exportName": "EnquiryActivityToggle", "variants": ["Future Glass"], "states": ["collapsed", "expanded"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse EnquiryActivityToggle for this Enquiries presentation.", "gallery": true},
  "enquiry-card-summary": {"source": "components/enquiries/EnquiriesTriageList.tsx", "exportName": "EnquirySummary", "variants": ["Future Glass"], "states": ["selected filter", "populated", "one-sided", "zero", "loading", "unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["shared-ratio-meter", "enquiry-summary-filters"], "applicability": "future-glass", "replacementGuidance": "Reuse EnquirySummary for this Enquiries presentation.", "gallery": true, "composition": {"page": "/agent/enquiries", "consumer": "app/agent/enquiries/page.tsx", "renderedIn": "components/enquiries/EnquiriesTriageList.tsx", "fixture": {"source": "app/dev/canonical/EnquiriesCardSpecimens.tsx", "exportName": "EnquirySummaryCardSpecimen"}}},
  "enquiry-card-queue": {"source": "components/enquiries/EnquiriesTriageList.tsx", "exportName": "EnquiryQueue", "variants": ["Future Glass"], "states": ["selected row", "single property", "many properties", "compact picker", "empty", "loading", "unavailable"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["enquiry-queue-rows", "enquiry-navigation", "reminders-search-field"], "applicability": "future-glass", "replacementGuidance": "Reuse EnquiryQueue for this Enquiries presentation.", "gallery": true, "composition": {"page": "/agent/enquiries", "consumer": "app/agent/enquiries/page.tsx", "renderedIn": "components/enquiries/EnquiriesTriageList.tsx", "fixture": {"source": "app/dev/canonical/EnquiriesCardSpecimens.tsx", "exportName": "EnquiryQueueCardSpecimen"}}},
  "enquiry-card-detail": {"source": "components/enquiries/EnquiriesTriageList.tsx", "exportName": "EnquiriesTriageList", "variants": ["Future Glass"], "states": ["seller and buyer responsibility", "activity collapsed and expanded", "activity loading and unavailable", "expected replies", "partial replies", "on hold", "missing solicitor", "missing solicitor on phone", "pending action", "failed action", "empty", "loading", "unavailable"], "ruleIds": ["contract.components", "contract.interaction", "contract.spacing"], "dependencies": ["enquiry-ownership", "enquiry-activity", "enquiry-activity-toggle", "enquiry-action-cluster", "enquiry-email-preview", "shared-date-field", "shared-popover", "shared-action-buttons"], "applicability": "future-glass", "replacementGuidance": "Align the header, expected replies and activity to one card inset. Check the compact missing-solicitor state with the standard secondary button padding.", "gallery": true, "composition": {"page": "/agent/enquiries", "consumer": "app/agent/enquiries/page.tsx", "renderedIn": "app/agent/enquiries/page.tsx", "fixture": {"source": "app/dev/canonical/EnquiriesCardSpecimens.tsx", "exportName": "EnquiryDetailCardSpecimen"}}},
  "shared-split-button": {"source": "components/ui/SplitButton.tsx", "exportName": "SplitButton", "variants": ["coral", "success", "neutral", "outline/ghost", "menu-owning", "controlled caret", "supplied caret (hub RowActionMenu)", "solo"], "states": ["rest", "hover", "pressed", "focus-visible", "disabled", "menu open"], "ruleIds": ["contract.components", "contract.interaction", "contract.colour"], "dependencies": ["shared-action-buttons", "shared-popover"], "applicability": "shared", "replacementGuidance": "THE one split-button. Pass `menu` for a self-contained Popover, `caretExpanded`+`onCaretClick` for a caller-owned menu, or `caret` to supply a ready-made caret+menu node. ChaseSplitButton (reminders), the enquiries action cluster and HubSplitButton (hub, supplies its RowActionMenu) all delegate here.", "gallery": true},
  "shared-ratio-meter": {"source": "components/ui/RatioMeter.tsx", "exportName": "RatioMeter", "variants": ["distribution bar (two-segment)", "proportional split"], "states": ["balanced", "single-sided", "all one side", "genuine zero", "partial", "empty", "loading", "unavailable"], "ruleIds": ["contract.components", "contract.motion"], "dependencies": ["shared-stacked-bar"], "applicability": "shared", "replacementGuidance": "The one authoritative proportional meter. It composes StackedBar and adds the math, genuine-zero/partial handling, states, accessible values and reduced-motion easing. The Enquiries distribution bar is this meter in its two-segment config (EnquirySummary renders it directly).", "gallery": true},
  "enquiry-action-cluster": {"source": "components/enquiries/EnquiriesTriageList.tsx", "exportName": "RowActions", "variants": ["Future Glass", "Current"], "states": ["seller primary and secondary order", "buyer primary", "phone wrapping", "mark satisfied armed", "menu open", "backdate popover", "pending", "disabled"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["shared-split-button", "shared-popover", "shared-date-field", "shared-action-buttons"], "applicability": "future-glass", "replacementGuidance": "Put the primary action first. Keep the overflow with the workflow actions and align Activity to the right, including when it wraps.", "gallery": true},
  "enquiry-email-preview": {"source": "components/enquiries/EnquiryEmailPreview.tsx", "exportName": "EnquiryEmailPreview", "variants": ["Future Glass (glass drawer)", "legacy drawer"], "states": ["rendered email", "loading", "unavailable", "open in new window"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Reuse EnquiryEmailPreview to show a sent chase true-to-inbox. The fixture prop drives demo-safe loading/error/ready states with no server read.", "gallery": true},
  "enquiry-loading": {"source": "components/enquiries/EnquiriesLoading.tsx", "exportName": "EnquiriesLoading", "variants": ["full", "summary", "queue", "detail"], "states": ["full", "summary", "queue", "detail", "wide (>700)", "compact (<700)", "reduced motion"], "ruleIds": ["contract.components", "contract.motion"], "dependencies": ["enquiry-card-summary", "enquiry-card-queue", "enquiry-card-detail"], "applicability": "future-glass", "replacementGuidance": "Use EnquiriesLoading as the route loading fallback. It mirrors the real .fge-* workspace anatomy and reveals into place with no layout shift.", "gallery": true},
  "enquiry-add-solicitor": {"source": "components/enquiries/AddSolicitorModal.tsx", "exportName": "AddSolicitorModal", "variants": ["assign to a transaction side", "edit assignment", "glass"], "states": ["pick firm + handler", "validation", "saving", "saved", "demo-safe simulated save"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["shared-chase-drawer"], "applicability": "future-glass", "replacementGuidance": "Reuse AddSolicitorModal to assign an existing or new firm+handler to a sale side (wraps SolicitorPicker + saveSolicitorsAction). fixtureSelection gives a demo-safe save. Distinct from AddFirmModal.", "gallery": true},
  "solicitor-add-firm": {"source": "components/solicitors/AddFirmModal.tsx", "exportName": "AddFirmModal", "variants": ["new firm", "add case handler (lockFirm)"], "states": ["empty", "validation errors", "saving", "demo-safe simulated create"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "shared", "replacementGuidance": "Reuse AddFirmModal to create a brand-new firm + case handler record. The demo prop simulates the create without persisting. Distinct from AddSolicitorModal (which assigns a firm to a sale).", "gallery": true},
  "enquiry-refresh-recovery": {"source": "components/enquiries/EnquiriesTriageList.tsx", "exportName": "EnquiriesTriageList", "variants": ["Future Glass"], "states": ["content stays visible on refresh", "next or previous property after removal", "empty queue focus", "phone and tablet toolbar", "enquiries resolved cue", "enquiries updated cue"], "ruleIds": ["contract.components", "contract.interaction", "contract.motion"], "dependencies": ["enquiry-card-detail", "reminders-action-feedback"], "applicability": "future-glass", "replacementGuidance": "Preserve selection and focus when a property leaves the queue. Review the complete toolbar and card at phone, tablet and available widths.", "gallery": true},
  "enquiry-partial-success": {"source": "components/enquiries/EnquiriesTriageList.tsx", "exportName": "surfaceOutcome", "variants": ["Future Glass"], "states": ["sent", "logged", "failed", "uncertain"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": ["reminders-action-feedback"], "applicability": "future-glass", "replacementGuidance": "Surface a send/chase outcome honestly through the shell feedback: a clean success for sent, informational for logged/uncertain, and a persistent error (draft kept) for a failed send.", "gallery": true},
  "shared-count-badge": {
    source: "components/ui/CountBadge.tsx",
    exportName: "CountBadge",
    variants: ["navigation", "collapsed rail overlay", "reminder status"],
    states: ["blurred digit swap on Reminders section count change", "account primary", "urgent", "coming up", "neutral", "zero"],
    ruleIds: ["contract.colour", "contract.typography", "contract.components"],
    dependencies: ["shared-animated-number"],
    applicability: "future-glass",
    replacementGuidance: "Navigation counts use the account accent. Reminder counts use the semantic status of their bucket. Preserve zero where it describes an empty bucket.",
    gallery: true,
  },
  "shared-snooze-bell": {
    source: "components/ui/SnoozeBell.tsx",
    exportName: "SnoozeBell",
    variants: ["icon-only action", "labelled bulk action"],
    states: ["rest", "hover", "reduced motion"],
    ruleIds: ["contract.iconography", "contract.motion"],
    dependencies: [],
    applicability: "future-glass",
    replacementGuidance: "Render within a shared snooze trigger so the existing Z animation follows button hover.",
    gallery: false,
  },
  "shared-date-field": {
    source: "components/ui/DateField.tsx",
    exportName: "DateField",
    variants: ["native date picker"],
    states: ["empty", "focused for keyboard entry", "selected", "disabled", "minimum date"],
    ruleIds: ["contract.interaction", "contract.components"],
    dependencies: [],
    applicability: "shared",
    replacementGuidance: "Reuse the native DateField with an accessible name and workflow limits. Show the friendly placeholder only while the empty field is idle.",
    gallery: true,
  },
  "auth-viewport": {
    source: "components/auth/AuthViewport.tsx", exportName: "AuthViewport",
    variants: ["Sign in", "Registration", "Two-step sign-in", "Social registration", "Work email", "Agency approval", "Recovery", "Invitation"],
    states: ["Full height", "Short screen", "Sign-in shine", "Keyboard", "Validation", "Cookie choices", "Help"],
    ruleIds: ["contract.components", "contract.spacing", "contract.interaction", "contract.motion"],
    dependencies: ["shared-auth-input", "shared-auth-last-used", "shared-auth-arrival", "shared-action-buttons"],
    applicability: "shared", gallery: false,
    replacementGuidance: "Use AuthFrame or InvitationFrame. Canonical → Auth uses the same forms. Reserve the one-off shine for the main Sign in button. Check the stationary backdrop and scrolling on the standalone routes.",
  },
  "shared-auth-arrival": {
    source: "components/auth/Arrival.tsx", exportName: "Arrival",
    variants: ["Account created", "Signed in", "Joining an agency"],
    states: ["Signing in", "Opening workspace", "Slow connection", "Continue into Welcome", "Recovery"],
    ruleIds: ["contract.components","contract.interaction","contract.motion"], dependencies: ["shared-action-buttons"],
    applicability: "shared", replacementGuidance: "Use Arrival for account confirmation and the handoff into Welcome.", gallery: true,
  },
  "shared-auth-last-used": {"source":"components/auth/Providers.tsx","exportName":"LastUsed","variants":["Provider hint"],"states":["Last successful method"],"ruleIds":["contract.components"],"dependencies":[],"applicability":"shared","replacementGuidance":"Use on the last successful provider on this device only.","gallery":true},
  "shared-auth-input": {"source":"components/ui/LabelInput.tsx","exportName":"LabelInput","variants":["Auth email","Auth password"],"states":["empty","focused","filled","password revealed"],"ruleIds":["contract.components","contract.interaction"],"dependencies":["shared-floating-label-input"],"applicability":"shared","replacementGuidance":"Use the shared LabelInput for sign-in email and password fields.","gallery":true},
  "shared-floating-label-input": {"source":"components/ui/LabelInput.tsx","exportName":"LabelInput","variants":["Future Glass standard","Future Glass compact","In-app email","In-app password","Hub weather postcode via PostcodeInput"],"states":["empty","focused","filled","read only","password revealed","hover","invalid","loading","reduced motion","forced colours"],"ruleIds":["contract.components","contract.interaction","contract.motion"],"dependencies":[],"applicability":"shared","replacementGuidance":"Use LabelInput size app with standard density for Future Glass forms or compact for operational controls. Preserve existing Current and authentication presets.","gallery":true},
  "shared-single-line-input": {
    source: "components/arc/input/input.tsx",
    exportName: "Input",
    variants: ["single-line text"],
    states: ["empty", "filled", "focus", "disabled", "error"],
    ruleIds: ["contract.interaction", "contract.components"],
    dependencies: [],
    applicability: "shared",
    replacementGuidance: "Use for one line of text, with a persistent label.",
    gallery: true,
  },
  "shared-resizable-textarea": {
    source: "components/ui/AgentTextarea.tsx",
    exportName: "AgentTextarea",
    variants: ["vertically resizable"],
    states: ["empty", "filled", "focus", "disabled", "error"],
    ruleIds: ["contract.interaction", "contract.components"],
    dependencies: [],
    applicability: "shared",
    replacementGuidance: "Use for free text that needs more than one line.",
    gallery: true,
  },
  "shared-fixed-textarea": {
    source: "components/ui/AgentTextarea.tsx", exportName: "AgentTextarea",
    variants: ["fixed height"], states: ["empty", "filled", "focus", "disabled"],
    ruleIds: ["contract.interaction", "contract.components"], dependencies: [],
    applicability: "shared", replacementGuidance: "Use for a compact note with a stable field height.", gallery: true,
  },
  "shared-account-chase-button": {
    source: "app/dev/components/align/hub/rows.tsx", exportName: "AccountChaseButton",
    variants: ["account-coloured ghost", "Hub and Reminders circular envelope with animated send arrow", "Chase all with reminder count"], states: ["rest", "hover", "pressed", "focused", "disabled"],
    ruleIds: ["contract.interaction", "contract.colour"], dependencies: ["shared-popover"],
    applicability: "future-glass", replacementGuidance: "Use the Hub envelope for Chase and Chase all in Reminders. Include the affected count in the bulk action tooltip.", gallery: false,
  },
  "shared-contextual-pill": {
    source:"components/arc/button/button.tsx", exportName:"Button",
    variants:["contextual","text","leading icon","trailing chevron","long label","xs","sm","md","lg","card","inset"],
    states:["rest","hover","focus-visible","pressed","disabled","processing","success","failure","retry","reduced motion"],
    ruleIds:["contract.components","contract.interaction","contract.motion","contract.colour"], dependencies:["shared-action-buttons"],
    applicability:"future-glass", replacementGuidance:"Use a contextual pill beside a short administrative requirement. Keep the main action primary and low-emphasis utilities ghost. Use a trailing chevron for navigation and reserve processing and confirmation for mutations.", gallery:true,
  },
  "shared-action-buttons": {
    source: "components/arc/button/button.tsx", exportName: "Button",
    variants: ["neutral primary", "secondary", "contextual", "ghost", "ghost with compact secondary treatment", "destructive", "accent outline"],
    states: ["rest", "hover", "pressed", "focus-visible", "disabled", "pending"],
    ruleIds: ["contract.components", "contract.interaction", "contract.colour"], dependencies: [],
    applicability: "future-glass", replacementGuidance: "Use one neutral primary for the main action. Use secondary for supporting actions, ghost for low-emphasis actions and danger for destructive actions.", gallery: true,
  },
  "shared-account-primary-button": {
    source: "components/ui/AccountPrimaryButton.tsx", exportName: "AccountPrimaryButton",
    variants: ["account primary"], states: ["rest", "hover", "pressed", "focused", "disabled", "pending"],
    ruleIds: ["contract.interaction", "contract.colour"], dependencies: ["shared-action-buttons"],
    applicability: "future-glass", replacementGuidance: "Use a flat account-colour fill with a contrasting label for expressly account-coloured actions.", gallery: true,
  },
  "snooze-quick-choices": {
    source: "components/reminders/SnoozeMenu.tsx", exportName: "SnoozeQuickChoices",
    variants: ["equal-width two by two"], states: ["unselected", "selected", "disabled", "focused"],
    ruleIds: ["contract.interaction", "contract.components", "contract.dimensions"], dependencies: [],
    applicability: "shared", replacementGuidance: "Use for the four quick working-day choices in the shared snooze popover.", gallery: true,
  },
  "reminders-snooze-menu": {
    source: "components/reminders/SnoozeMenu.tsx",
    exportName: "SnoozeMenu",
    variants: ["individual","bulk", "To-Do", "Hub circular bell with Snooze tooltip"],
    states: ["quick duration","custom date","optional reason","wake preview"],
    ruleIds: ["contract.components", "contract.interaction"],
    dependencies: ["shared-snooze-bell", "shared-popover", "shared-date-field", "shared-fixed-textarea", "shared-account-primary-button", "snooze-quick-choices", "todo-task-schedule"],
    applicability: "future-glass",
    replacementGuidance: "Try the individual and bulk triggers. Confirming only records a local preview result.",
    gallery: true,
  },
  "reminders-action-feedback": {
    source: "components/layout/futureglass/shell-feedback.tsx",
    exportName: "ShellFeedbackIsland",
    variants: ["Hub", "Reminders", "Enquiries", "Completions", "To-Do", "Files", "Chains", "Automated emails", "Analytics", "Clients"],
    states: ["pending","confirmed","blocked","partial success","sent","email handoff","informational","failure"],
    ruleIds: ["contract.components", "contract.interaction"],
    dependencies: [],
    applicability: "future-glass",
    replacementGuidance: "Trigger a simulated outcome and watch the existing top-navigation pill.",
    gallery: true,
  },
  "reminders-autopilot-preview": {
    source: "components/reminders/AutoChasePreviewModal.tsx",
    exportName: "AutoChasePreviewModal",
    variants: ["scheduled","paused"],
    states: ["countdown","email preview","preview unavailable"],
    ruleIds: ["contract.components", "contract.interaction"],
    dependencies: ["reminders-autopilot-countdown"],
    applicability: "future-glass",
    replacementGuidance: "Compare scheduled and paused countdowns, then open a local email preview or its error state.",
    gallery: true,
  },
  "reminders-toolbar": {
    source: "components/reminders/fg/RemindersWorkspace.tsx",
    exportName: "RemindersWorkspace",
    variants: ["search and side filter"],
    states: ["all","seller","buyer","search populated","no matches"],
    ruleIds: ["contract.components", "contract.interaction"],
    dependencies: ["reminders-search-field"],
    applicability: "future-glass",
    replacementGuidance: "See the shared Search field and Travelling tabs gallery examples.",
    gallery: false,
  },
  "shared-chase-drawer": {
    source: "components/chase/ChaseDrawer.tsx",
    exportName: "ChaseDrawer",
    variants: ["single chase","Chase all","enquiry escalation"],
    states: ["recipient available","missing recipient","enquiry (solicitor) variant"],
    ruleIds: ["contract.components", "contract.interaction"],
    dependencies: [],
    applicability: "shared",
    replacementGuidance: "Inspect the shared composer with fixture data, including the enquiry-escalation variant (enquiry prop, prefer solicitor). Sending, contact writes and external handoffs are disabled.",
    gallery: true,
  },
  "shared-inline-step-confirmation": {
    source: "components/milestones/InlineStepConfirmation.tsx",
    exportName: "InlineStepConfirmation",
    variants: ["Hub", "Reminders"],
    states: ["today", "earlier date", "saving", "rejected with date retained", "cancelled"],
    ruleIds: ["contract.components", "contract.interaction"],
    dependencies: ["shared-date-field", "shared-action-buttons"],
    applicability: "future-glass",
    replacementGuidance: "Use the shared inline date form for a single step confirmation. Keep the form open and retain the date on failure.",
    gallery: false,
  },
  "shared-milestone-date-confirmation": {
    source: "components/milestones/ConfirmMilestoneDateModal.tsx",
    exportName: "ConfirmMilestoneDateModal",
    variants: ["bulk exchange", "bulk completion", "single inline step"],
    states: ["today", "earlier date", "inline rejection"],
    ruleIds: ["contract.components", "contract.interaction"],
    dependencies: ["shared-inline-step-confirmation"],
    applicability: "shared",
    replacementGuidance: "Use the existing date dialog for bulk exchange and completion prompts, and InlineStepConfirmation for an individual row.",
    gallery: true,
  },
  "reminders-long-context": {
    source: "components/reminders/fg/ReminderRow.tsx",
    exportName: "ReminderRow",
    variants: ["long context","joint recipients"],
    states: ["collapsed context","expanded context"],
    ruleIds: ["contract.components", "contract.interaction"],
    dependencies: ["reminders-expanded-row"],
    applicability: "future-glass",
    replacementGuidance: "Review the actual reminder row when the description wraps and two people are being chased.",
    gallery: true,
  },
  "reminders-autopilot-countdown": {
    source: "components/reminders/AutoChaseCountdown.tsx",
    exportName: "AutoChaseCountdown",
    variants: ["scheduled", "paused"],
    states: ["countdown", "paused until"],
    ruleIds: ["contract.content"],
    dependencies: [],
    applicability: "shared",
    replacementGuidance: "Use the resolved next-send time and pause date from the automation source.",
    gallery: false,
  },
  "reminders-card-attention": {
    source: "components/reminders/fg/RemindersWorkspace.tsx",
    exportName: "RemindersWorkspace",
    variants: ["Needs your attention"],
    states: ["expanded", "collapsed", "populated", "many reminders", "empty", "filtered empty", "loading", "unavailable", "alternate actions"],
    ruleIds: ["contract.components", "contract.content", "contract.motion"],
    dependencies: ["reminders-property-header", "reminders-expanded-row", "shared-count-badge"],
    applicability: "future-glass",
    replacementGuidance: "Review the actual workspace bucket with synthetic data and demo callbacks.",
    gallery: true,
    composition: {
      page: "reminders",
      consumer: "app/agent/work-queue/page.tsx",
      renderedIn: "app/agent/work-queue/page.tsx",
      fixture: { source: "app/dev/canonical/RemindersCardSpecimens.tsx", exportName: "RemindersAttentionCardSpecimen" },
    },
  },
  "reminders-card-upcoming": {
    source: "components/reminders/fg/RemindersWorkspace.tsx",
    exportName: "RemindersWorkspace",
    variants: ["Coming up"],
    states: ["expanded", "collapsed", "populated", "many reminders", "empty", "filtered empty", "loading", "unavailable", "alternate actions"],
    ruleIds: ["contract.components", "contract.content", "contract.motion"],
    dependencies: ["reminders-property-header", "reminders-expanded-row", "shared-count-badge"],
    applicability: "future-glass",
    replacementGuidance: "Review the actual workspace bucket with synthetic data and demo callbacks.",
    gallery: true,
    composition: {
      page: "reminders",
      consumer: "app/agent/work-queue/page.tsx",
      renderedIn: "app/agent/work-queue/page.tsx",
      fixture: { source: "app/dev/canonical/RemindersCardSpecimens.tsx", exportName: "RemindersUpcomingCardSpecimen" },
    },
  },
  "reminders-card-autopilot": {
    source: "components/reminders/fg/RemindersWorkspace.tsx",
    exportName: "RemindersWorkspace",
    variants: ["On autopilot"],
    states: ["expanded", "collapsed", "populated", "many reminders", "empty", "filtered empty", "loading", "unavailable"],
    ruleIds: ["contract.components", "contract.content", "contract.motion"],
    dependencies: ["reminders-property-header", "reminders-expanded-row", "shared-count-badge"],
    applicability: "future-glass",
    replacementGuidance: "Review the actual workspace bucket with synthetic data and demo callbacks.",
    gallery: true,
    composition: {
      page: "reminders",
      consumer: "app/agent/work-queue/page.tsx",
      renderedIn: "app/agent/work-queue/page.tsx",
      fixture: { source: "app/dev/canonical/RemindersCardSpecimens.tsx", exportName: "RemindersAutopilotCardSpecimen" },
    },
  },
  "reminders-card-chased": {
    source: "components/reminders/fg/RemindersWorkspace.tsx",
    exportName: "RemindersWorkspace",
    variants: ["Chased"],
    states: ["expanded", "collapsed", "populated", "many reminders", "empty", "filtered empty", "loading", "unavailable", "alternate actions"],
    ruleIds: ["contract.components", "contract.content", "contract.motion"],
    dependencies: ["reminders-property-header", "reminders-expanded-row", "shared-count-badge"],
    applicability: "future-glass",
    replacementGuidance: "Review the actual workspace bucket with synthetic data and demo callbacks.",
    gallery: true,
    composition: {
      page: "reminders",
      consumer: "app/agent/work-queue/page.tsx",
      renderedIn: "app/agent/work-queue/page.tsx",
      fixture: { source: "app/dev/canonical/RemindersCardSpecimens.tsx", exportName: "RemindersChasedCardSpecimen" },
    },
  },
  "reminders-card-snoozed": {
    source: "components/reminders/fg/RemindersWorkspace.tsx",
    exportName: "RemindersWorkspace",
    variants: ["Snoozed"],
    states: ["expanded", "collapsed", "populated", "many reminders", "empty", "filtered empty", "loading", "unavailable", "one snoozed reminder"],
    ruleIds: ["contract.components", "contract.content", "contract.motion"],
    dependencies: ["reminders-property-header", "reminders-expanded-row", "shared-count-badge"],
    applicability: "future-glass",
    replacementGuidance: "Review the actual workspace bucket with synthetic data and demo callbacks.",
    gallery: true,
    composition: {
      page: "reminders",
      consumer: "app/agent/work-queue/page.tsx",
      renderedIn: "app/agent/work-queue/page.tsx",
      fixture: { source: "app/dev/canonical/RemindersCardSpecimens.tsx", exportName: "RemindersSnoozedCardSpecimen" },
    },
  },
  "reminders-enquiry-card": {
    source: "components/reminders/fg/RemindersCards.tsx",
    exportName: "EnquiryCard",
    variants: ["escalated enquiry"],
    states: ["populated", "nudge count", "chase / mark-raised actions"],
    ruleIds: ["contract.components", "contract.content", "contract.interaction"],
    dependencies: ["reminders-expanded-row", "shared-chase-drawer", "shared-account-chase-button", "shared-popover"],
    applicability: "future-glass",
    replacementGuidance: "Review the real EnquiryCard with a synthetic escalated enquiry; actions are demo-isolated.",
    gallery: true,
    composition: {
      page: "reminders",
      consumer: "app/agent/work-queue/page.tsx",
      renderedIn: "components/reminders/fg/RemindersWorkspace.tsx",
      fixture: { source: "app/dev/canonical/RemindersCardSpecimens.tsx", exportName: "RemindersEnquiryCardSpecimen" },
    },
  },
  "reminders-snoozed-group": {
    source: "components/reminders/fg/RemindersCards.tsx",
    exportName: "SnoozedGroup",
    variants: ["single snoozed", "multiple snoozed"],
    states: ["collapsed", "expanded", "wake now", "wake all", "extend snooze"],
    ruleIds: ["contract.components", "contract.interaction", "contract.motion"],
    dependencies: ["reminders-property-header", "reminders-expanded-row", "reminders-snooze-menu"],
    applicability: "future-glass",
    replacementGuidance: "Review the real SnoozedGroup with its Wake now / Wake all / Extend snooze cluster; actions are demo-isolated.",
    gallery: true,
    composition: {
      page: "reminders",
      consumer: "app/agent/work-queue/page.tsx",
      renderedIn: "components/reminders/fg/RemindersWorkspace.tsx",
      fixture: { source: "app/dev/canonical/RemindersCardSpecimens.tsx", exportName: "RemindersSnoozedGroupSpecimen" },
    },
  },
  "reminders-property-header": {
    source: "components/reminders/fg/RemindersCards.tsx",
    exportName: "ReminderPropertyHeader",
    variants: ["active reminders", "snoozed reminders"],
    states: ["collapsed", "expanded", "single reminder", "bulk actions", "stacked counts", "client off or paused", "solicitor off", "combined notices", "vertical bulk menu", "Needs your attention photo or floorplan at all widths"],
    ruleIds: ["contract.components", "contract.typography", "contract.motion"],
    dependencies: ["shared-snooze-bell", "shared-popover", "shared-account-primary-button", "shared-property-thumb"],
    applicability: "future-glass",
    replacementGuidance: "Use the property disclosure header and provide eligible bulk actions through its children.",
    gallery: true,
    composition: {
      page: "reminders",
      consumer: "components/reminders/fg/RemindersWorkspace.tsx",
      renderedIn: "components/reminders/fg/RemindersCards.tsx",
      fixture: { source: "app/dev/canonical/RemindersRowSpecimens.tsx", exportName: "ReminderPropertyHeaderSpecimen" },
    },
  },
  "reminders-expanded-row": {
    source: "components/reminders/fg/ReminderRow.tsx",
    exportName: "ReminderRow",
    variants: ["attention", "upcoming", "autopilot", "chased", "snoozed"],
    states: ["with recipient", "with context", "single action", "bulk group content", "circular Chase and Snooze actions at all widths"],
    ruleIds: ["contract.components", "contract.content"],
    dependencies: ["shared-snooze-bell", "contact-avatar", "shared-popover", "shared-account-chase-button", "reminders-snooze-menu", "shared-inline-step-confirmation"],
    applicability: "future-glass",
    replacementGuidance: "Use the shared row with a resolved reminder model and the applicable actions.",
    gallery: true,
    composition: {
      page: "reminders",
      consumer: "components/reminders/fg/RemindersWorkspace.tsx",
      renderedIn: "components/reminders/fg/RemindersCards.tsx",
      fixture: { source: "app/dev/canonical/RemindersRowSpecimens.tsx", exportName: "ReminderRowSpecimen" },
    },
  },
  "reminders-search-field": {
    source: "components/ui/SearchField.tsx",
    exportName: "SearchField",
    variants: ["Reminders search", "Enquiries search", "Completions", "To-Do", "Updates", "Automated emails", "All / My Files", "Chains"],
    states: ["empty", "populated", "clear search", "hover", "keyboard focus"],
    ruleIds: ["contract.components", "contract.interaction"],
    dependencies: ["files-address-search"],
    applicability: "future-glass",
    replacementGuidance: "Match the Files search treatment and supply the page’s accessible name and placeholder. Keep its hairline neutral through hover and focus, with graduated shadow and a forced-colour focus outline. The workspace owns the query and results.",
    gallery: true,
  },
  "contact-avatar": {
    source: "components/ui/Avatar.tsx",
    exportName: "ContactAvatar",
    variants: ["role-based initials", "neutral initials", "photo"],
    states: ["no photo", "unknown identity", "photo loading", "photo unavailable", "photo loaded"],
    ruleIds: ["contract.components", "contract.colour"],
    dependencies: [],
    applicability: "shared",
    replacementGuidance: "Pass identityRole to use the approved role palette and initials fallback.",
    gallery: false,
  },
  "shared-stacked-bar": {
    source: "components/ui/StackedBar.tsx",
    exportName: "StackedBar",
    variants: ["single share with remaining track", "multiple proportional segments"],
    states: ["zero share", "partial share", "full share", "dimmed segment"],
    ruleIds: ["contract.components", "contract.colour"],
    dependencies: [],
    applicability: "shared",
    replacementGuidance: "Use percentage segments for a single whole. The consuming composition supplies the values, labels and motion.",
    gallery: false,
  },
  "shared-skeleton": {
    source: "components/ui/Skeleton.tsx",
    exportName: "Skeleton",
    variants: ["line", "block", "circle", "card"],
    states: ["animated loading", "static placeholder", "reduced motion"],
    ruleIds: ["contract.components", "contract.motion"],
    dependencies: [],
    applicability: "shared",
    replacementGuidance: "Compose these placeholders to match the loading anatomy. The consuming composition owns its loading announcement.",
    gallery: false,
  },
  "role-avatar-fallbacks": {
    source: "components/ui/AvatarIdentity.tsx",
    exportName: "AvatarIdentity",
    variants: ["individual", "grouped", "responsive"],
    states: ["estate agent", "sales progressor", "seller", "seller's solicitor", "buyer", "buyer's solicitor", "neutral solicitor", "mortgage broker", "photo loaded", "photo loading (shimmer)", "photo failed → initials", "unknown identity"],
    ruleIds: ["contract.components", "contract.colour", "contract.interaction"],
    dependencies: ["contact-avatar", "shared-popover"],
    applicability: "future-glass",
    replacementGuidance: "Reuse the Align role palette through AvatarIdentity or ContactAvatar. Keep role labels available independently of colour.",
    gallery: true,
  },
  "navigation-visibility-expanded": {
    source: "components/layout/futureglass/FutureGlassVisibilitySelector.tsx",
    exportName: "FutureGlassVisibilitySelector",
    variants: ["expanded rail", "mobile drawer"],
    states: ["all sales", "my sales", "keyboard focus", "reduced motion"],
    ruleIds: ["contract.navigation", "contract.motion"],
    dependencies: [],
    applicability: "future-glass",
    replacementGuidance: "Use neutral GlassTabs below Search with the existing shell eligibility and persisted scope.",
    gallery: true,
  },
  "navigation-visibility-collapsed": {
    source: "components/layout/futureglass/FutureGlassVisibilitySelector.tsx",
    exportName: "FutureGlassVisibilitySelector",
    variants: ["collapsed rail"],
    states: ["all", "mine", "popover open", "keyboard focus and return"],
    ruleIds: ["contract.navigation"],
    dependencies: [],
    applicability: "future-glass",
    replacementGuidance: "Show the active icon and short label on the rail trigger. Use the shared popover and the same scope control.",
    gallery: true,
  },
  "navigation-menu-pending-work": {
    "source": "components/layout/futureglass/FutureGlassTopBar.tsx",
    "exportName": "NavigationMenuButton",
    "variants": [
      "compact", "collapsed rail", "expanded rail", "search launcher"
    ],
    "states": [
      "idle",
      "pending work",
      "open", "hover", "keyboard focus", "count changes"
    ],
    "ruleIds": [
      "contract.navigation"
    ],
    "dependencies": [],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the listed export and variant in its documented context. Compare any proposed replacement against its state and interaction contract.",
    "gallery": true
  },
  "top-bar-refresh": {
    "source": "components/layout/futureglass/FutureGlassTopBar.tsx",
    "exportName": "TopBarRefreshButton",
    "variants": [
      "shell · wide leading slot",
      "shell · compact trailing slot"
    ],
    "states": [
      "ready",
      "refreshing"
    ],
    "ruleIds": [
      "contract.navigation"
    ],
    "dependencies": [],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the listed export and variant in its documented context. Compare any proposed replacement against its state and interaction contract.",
    "gallery": true
  },
  "top-bar-notifications": {
    "source": "components/layout/AgentBell.tsx",
    "exportName": "AgentBellButton",
    "variants": [
      "shell trigger"
    ],
    "states": [
      "read",
      "unread"
    ],
    "ruleIds": [
      "contract.navigation"
    ],
    "dependencies": [],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the listed export and variant in its documented context. Compare any proposed replacement against its state and interaction contract.",
    "gallery": true
  },
  "top-bar-new-sale": {
    "source": "components/layout/futureglass/FutureGlassTopBar.tsx",
    "exportName": "TopBarActionButton",
    "variants": [
      "Hub and Files: New sale", "To-Do: Add task", "Reviews: Add review"
    ],
    "states": [
      "labelled", "icon only"
    ],
    "ruleIds": [
      "contract.navigation"
    ],
    "dependencies": [],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the listed export and variant in its documented context. Compare any proposed replacement against its state and interaction contract.",
    "gallery": true
  },
  "reminders-side-filter": {"source": "components/reminders/fg/RemindersWorkspace.tsx", "exportName": "ReminderSideFilter", "variants": ["Future Glass"], "states": ["All", "Seller", "Buyer"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Review the application variant in the shared pattern specimen.", "gallery": false},
  "enquiry-side-filter": {"source": "components/enquiries/EnquiriesTriageList.tsx", "exportName": "EnquirySideFilter", "variants": ["Future Glass"], "states": ["All sides", "Seller’s side", "Buyer’s side"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Review the application variant in the shared pattern specimen.", "gallery": false},
  "reminder-bulk-actions": {"source": "components/reminders/fg/RemindersCards.tsx", "exportName": "ReminderBulkActions", "variants": ["Future Glass"], "states": ["bulk snooze", "bulk chase", "bulk action menu"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Review the application variant in the shared pattern specimen.", "gallery": false},
  "enquiry-row-actions": {"source": "components/enquiries/EnquiriesTriageList.tsx", "exportName": "RowActions", "variants": ["Future Glass"], "states": ["seller responsible", "buyer responsible", "on hold", "earlier update", "confirmation"], "ruleIds": ["contract.components", "contract.interaction"], "dependencies": [], "applicability": "future-glass", "replacementGuidance": "Review the application variant in the shared pattern specimen.", "gallery": false},
  "hub-attention-tabs": {
    "source": "app/dev/components/align/hub/CombinedAttentionCard.tsx",
    "exportName": "AttentionTabs",
    "variants": ["Hub inline", "Hub compact icon grid", "Reminders", "Enquiries", "Completions", "To-Do", "Updates", "Automated emails", "All / My Files", "Chains"],
    "states": [
      "selected",
      "unselected",
      "count",
      "urgency dot"
    ],
    "ruleIds": [
      "contract.components"
    ],
    "dependencies": ["reminders-side-filter", "enquiry-side-filter", "completion-tabs", "todo-view-tabs", "updates-grouping-tabs", "automation-destination-tabs", "files-view-tabs", "files-status-tabs", "chain-collection-tabs"],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the listed export and variant in its documented context. Compare any proposed replacement against its state and interaction contract.",
    "gallery": true
  },
  "hub-attention-requirement": {
    "source": "app/dev/components/align/hub/rows.tsx",
    "exportName": "AttentionRequirement",
    "variants": [
      "semantic urgency"
    ],
    "states": [
      "overdue",
      "due today",
      "escalated"
    ],
    "ruleIds": [
      "contract.colour"
    ],
    "dependencies": [],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the listed export and variant in its documented context. Compare any proposed replacement against its state and interaction contract.",
    "gallery": true
  },
  "shared-property-thumb": {
    source: "components/ui/PropertyThumb.tsx", exportName: "PropertyThumb",
    variants: ["property photo", "Future Glass floorplan fallback"], states: ["loading", "loaded", "missing photo", "failed photo"],
    ruleIds: ["contract.components"], dependencies: [], applicability: "shared", gallery: true,
    replacementGuidance: "Use for property photos and the appearance-specific fallback. Sign property photos on the server.",
  },
  "hub-attention-property": {
    "source": "app/dev/components/align/hub/rows.tsx",
    "exportName": "AttentionPropertyLink",
    "variants": [
      "two-line address", "compact address with thumbnail"
    ],
    "states": [
      "default",
      "hover",
      "focus"
    ],
    "ruleIds": [
      "contract.typography"
    ],
    "dependencies": ["shared-property-thumb"],
    "applicability": "future-glass",
    "replacementGuidance": "Show the shared thumbnail at all diary widths and in Hub attention rows at a card content width of 527px or less.",
    "gallery": true
  },
  "hub-reminder-actions": {
    "source": "app/dev/components/align/hub/rows.tsx",
    "exportName": "ReminderRowActions",
    "variants": [
      "row actions", "compact right-aligned snooze and chase", "tinted circles with Snooze and Chase tooltips"
    ],
    "states": [
      "ready",
      "pending",
      "error"
    ],
    "ruleIds": [
      "contract.interaction"
    ],
    "dependencies": [
      "hub-reminder-popover",
      "shared-account-chase-button",
      "reminders-snooze-menu"
    ],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the listed export and variant in its documented context. Compare any proposed replacement against its state and interaction contract.",
    "gallery": true
  },
  "hub-attention-more": {
    "source": "app/dev/components/align/hub/CombinedAttentionCard.tsx",
    "exportName": "AttentionMoreLink",
    "variants": [
      "account primary text"
    ],
    "states": [
      "default",
      "hover",
      "focus"
    ],
    "ruleIds": [
      "contract.interaction"
    ],
    "dependencies": [],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the listed export and variant in its documented context. Compare any proposed replacement against its state and interaction contract.",
    "gallery": true
  },
  "hub-reminder-popover": {
    "source": "app/dev/components/align/hub/rows.tsx",
    "exportName": "ReminderActionsPopover",
    "variants": ["Hub vertical", "Reminders", "Reminders bulk", "Enquiries"],
    "states": [
      "closed",
      "open",
      "dismissed"
    ],
    "ruleIds": [
      "contract.surfaces"
    ],
    "dependencies": ["reminder-bulk-actions", "enquiry-row-actions",
      "action-popover-surface",
      "shared-popover"
    ],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the listed export and variant in its documented context. Compare any proposed replacement against its state and interaction contract.",
    "gallery": true
  },
  "action-popover-surface": {
    "source": "app/dev/components/align/hub/rows.tsx",
    "exportName": "ActionPopoverSurface",
    "variants": [
      "Hub overflow"
    ],
    "states": [
      "light",
      "dark"
    ],
    "ruleIds": [
      "contract.surfaces"
    ],
    "dependencies": [],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the listed export and variant in its documented context. Compare any proposed replacement against its state and interaction contract.",
    "gallery": true
  },
  "diary-positive-empty": {
    "source": "components/futureglass/states.tsx",
    "exportName": "PositiveEmpty",
    "variants": [
      "positive"
    ],
    "states": [
      "confirmed empty"
    ],
    "ruleIds": [
      "contract.content"
    ],
    "dependencies": [
      "positive-empty-icon"
    ],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the listed export and variant in its documented context. Compare any proposed replacement against its state and interaction contract.",
    "gallery": true
  },
  "positive-empty-icon": {
    "source": "components/futureglass/states.tsx",
    "exportName": "PositiveEmptyIcon",
    "variants": [
      "positive"
    ],
    "states": [
      "rest",
      "entry"
    ],
    "ruleIds": [
      "contract.motion"
    ],
    "dependencies": [],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the listed export and variant in its documented context. Compare any proposed replacement against its state and interaction contract.",
    "gallery": true
  },
  "calendar-date-tile": {
    "source": "app/dev/components/align/hub/CalendarDateTile.tsx",
    "exportName": "CalendarDateTile",
    "variants": [
      "date tile"
    ],
    "states": [
      "rest",
      "date change"
    ],
    "ruleIds": [
      "contract.motion"
    ],
    "dependencies": [],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the listed export and variant in its documented context. Compare any proposed replacement against its state and interaction contract.",
    "gallery": true
  },
  "pipeline-stage-chart": {
    "source": "app/dev/components/align/hub/lower/LowerWorkspace.tsx",
    "exportName": "PipelineStages",
    "variants": [
      "stage chart"
    ],
    "states": [
      "populated",
      "zero stage",
      "update"
    ],
    "ruleIds": [
      "contract.motion"
    ],
    "dependencies": [
      "shared-animated-number"
    ],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the listed export and variant in its documented context. Compare any proposed replacement against its state and interaction contract.",
    "gallery": true
  },
  "pipeline-exchange-trend": {
    "source": "app/dev/components/align/hub/lower/LowerWorkspace.tsx",
    "exportName": "PipelineExchangeTrend",
    "variants": [
      "sparkline"
    ],
    "states": [
      "history",
      "no history"
    ],
    "ruleIds": [
      "contract.motion"
    ],
    "dependencies": [],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the listed export and variant in its documented context. Compare any proposed replacement against its state and interaction contract.",
    "gallery": true
  },
  "exchange-forecast-bars": {
    "source": "app/dev/components/align/hub/lower/LowerWorkspace.tsx",
    "exportName": "ForecastBars",
    "variants": [
      "five-week chart"
    ],
    "states": [
      "populated",
      "zero week",
      "update"
    ],
    "ruleIds": [
      "contract.motion"
    ],
    "dependencies": [
      "shared-popover",
      "shared-animated-number"
    ],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the listed export and variant in its documented context. Compare any proposed replacement against its state and interaction contract.",
    "gallery": true
  },
  "service-split-donut": {
    "source": "app/dev/components/align/hub/lower/LowerWorkspace.tsx",
    "exportName": "ServiceSplitChart",
    "variants": [
      "donut"
    ],
    "states": [
      "entry",
      "updated total"
    ],
    "ruleIds": [
      "contract.motion"
    ],
    "dependencies": [
      "shared-animated-number"
    ],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the listed export and variant in its documented context. Compare any proposed replacement against its state and interaction contract.",
    "gallery": true
  },
  "service-split-legend": {
    "source": "app/dev/components/align/hub/lower/LowerWorkspace.tsx",
    "exportName": "ServiceSplitLegend",
    "variants": [
      "legend"
    ],
    "states": [
      "fees shown",
      "fees hidden",
      "compact"
    ],
    "ruleIds": [
      "contract.content"
    ],
    "dependencies": [],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the listed export and variant in its documented context. Compare any proposed replacement against its state and interaction contract.",
    "gallery": true
  },
  "neutral-card-empty": {
    "source": "components/futureglass/states.tsx",
    "exportName": "NeutralCardEmpty",
    "variants": [
      "neutral"
    ],
    "states": [
      "confirmed empty"
    ],
    "ruleIds": [
      "contract.content"
    ],
    "dependencies": [],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the listed export and variant in its documented context. Compare any proposed replacement against its state and interaction contract.",
    "gallery": true
  },
  "shared-popover": {
    "source": "components/ui/Popover.tsx",
    "exportName": "Popover",
    "variants": [
      "menu",
      "popover"
    ],
    "states": [
      "closed",
      "open",
      "dismissed",
      "collision"
    ],
    "ruleIds": [
      "contract.surfaces"
    ],
    "dependencies": [],
    "applicability": "shared",
    "replacementGuidance": "Use the shared portal for floating menus and rich disclosures that need to escape the local container. Preserve appearance context and focus behaviour. The existing Hub row overflow is locally positioned and remains in scope for the Hub audit.",
    "gallery": false
  },
  "shared-animated-number": {
    "source": "components/ui/AnimatedNumber.tsx",
    "exportName": "AnimatedNumber",
    "variants": [
      "snap",
      "count-up"
    ],
    "states": [
      "entry",
      "update",
      "reduced motion"
    ],
    "ruleIds": [
      "contract.motion"
    ],
    "dependencies": [],
    "applicability": "shared",
    "replacementGuidance": "Use for changing data values. Opt into entry count-up only where specified.",
    "gallery": false
  },
  "hub-card-client-care": {
    "source": "components/hub/HubClientCare.tsx",
    "exportName": "HubClientCare",
    "variants": ["Wide","Compact"],
    "states": ["Populated","Many due","Joint sellers","Partial joint details","First contact","Missing details","No contacts","Failed email","Incoming contact","Call attempted","No progress","Rescheduled","Email only","Phone only","Last due","Up to date","All paused","No active sales","Loading","Unavailable","Detail loading","Detail error","Save failure"],
    "ruleIds": ["contract.components","contract.interaction"],
    "dependencies": ["hub-operational-compact-empty"],
    "applicability": "future-glass",
    "replacementGuidance": "Use the shared Client care workspace for inline actions on the selected side.",
    "gallery": true,
    "composition": {
      "page": "hub",
      "consumer": "app/agent/hub/hub-view.tsx",
      "renderedIn": "app/agent/hub/hub-view.tsx",
      "fixture": {"source":"app/dev/canonical/HubCareSpecimen.tsx","exportName":"HubCareSpecimen"}
    }
  },
  "hub-card-agenda": {
    "source": "components/todos/FutureGlassTodo.tsx",
    "exportName": "FutureGlassTodo",
    "variants": ["HubAgenda via hub prop", "Compact"],
    "states": ["Populated","Many items","Last check","First use","All clear","Loading","Unavailable"],
    "ruleIds": ["contract.components","contract.interaction"],
    "dependencies": ["shared-action-buttons","reminders-action-feedback","hub-operational-compact-empty"],
    "applicability": "future-glass",
    "replacementGuidance": "Use the Hub work card with isolated Canonical sample data.",
    "gallery": true,
    "composition": {
      "page": "hub",
      "consumer": "app/agent/hub/hub-view.tsx",
      "renderedIn": "app/agent/hub/workspace/HubWorkSlots.tsx",
      "fixture": {"source":"app/dev/canonical/HubWorkSpecimens.tsx","exportName":"AgendaSpecimen"}
    }
  },
  "hub-card-chain-actions": {
    "source": "components/hub/HubChainActions.tsx",
    "exportName": "HubChainActions",
    "variants": ["Future Glass", "Compact"],
    "states": ["Populated","Many items","Last check","First use","All clear","Loading","Unavailable"],
    "ruleIds": ["contract.components","contract.interaction"],
    "dependencies": ["shared-action-buttons","reminders-action-feedback","hub-operational-compact-empty"],
    "applicability": "future-glass",
    "replacementGuidance": "Use the Hub work card with isolated Canonical sample data.",
    "gallery": true,
    "composition": {
      "page": "hub",
      "consumer": "app/agent/hub/hub-view.tsx",
      "renderedIn": "app/agent/hub/workspace/HubWorkSlots.tsx",
      "fixture": {"source":"app/dev/canonical/HubWorkSpecimens.tsx","exportName":"ChainActionsSpecimen"}
    }
  },
  "hub-operational-section": {
    "source": "components/hub/HubOperationalSection.tsx",
    "exportName": "HubOperationalSection",
    "variants": [
      "Future Glass",
      "Compact layout beside Pipeline with full-width expanded checks"
    ],
    "states": [
      "mixed workload",
      "all clear",
      "many items",
      "all collapsed",
      "all expanded",
      "loading",
      "partly unavailable",
      "unavailable",
      "action fails",
      "restricted category fixture",
      "no categories fixture",
      "one to five authorised categories",
      "mixed loading and unavailable",
      "wide side-by-side and narrow stacked layout",
      "show and hide full-width queue details",
      "open an actionable category directly from the summary"
    ],
    "ruleIds": [
      "contract.components",
      "contract.interaction"
    ],
    "dependencies": [
      "hub-card-pipeline",
      "shared-action-buttons",
      "shared-count-badge",
      "shared-popover",
      "hub-triage-row-skeleton",
      "hub-triage-error",
      "shared-date-field",
      "hub-review-resume",
      "hub-review-withdraw",
      "hub-operational-risk",
      "hub-operational-mortgage",
      "hub-operational-filing",
      "hub-operational-reviews",
      "hub-operational-quiet",
      "hub-operational-accordion",
      "hub-operational-overflow",
      "hub-operational-drawer",
      "reminders-action-feedback",
      "hub-attention-property",
      "hub-attention-more",
      "hub-operational-compact-empty",
      "hub-card-attention",
      "hub-card-diary",
      "hub-card-weather",
      "hub-card-pipeline"
    ],
    "applicability": "future-glass",
    "replacementGuidance": "Use the live Hub renderer with isolated fixture callbacks for Canonical.",
    "gallery": true,
    "composition": {
      "page": "hub",
      "consumer": "app/agent/hub/hub-view.tsx",
      "renderedIn": "app/agent/hub/workspace/HubOperationalLive.tsx",
      "fixture": {
        "source": "app/dev/canonical/HubOperationalSpecimens.tsx",
        "exportName": "HubOperationalSectionSpecimen"
      }
    }
  },
  "hub-operational-risk": {
    "source": "components/hub/HubOperationalSection.tsx",
    "exportName": "HubOperationalSection",
    "variants": [
      "Future Glass"
    ],
    "states": [
      "populated",
      "empty",
      "many items",
      "collapsed",
      "expanded",
      "loading",
      "unavailable",
      "action fails"
    ],
    "ruleIds": [
      "contract.components",
      "contract.interaction"
    ],
    "dependencies": [
      "shared-action-buttons",
      "shared-count-badge",
      "shared-popover",
      "hub-triage-row-skeleton",
      "hub-triage-error",
      "hub-operational-accordion",
      "hub-operational-overflow",
      "hub-operational-drawer",
      "reminders-action-feedback",
      "hub-attention-property",
      "hub-attention-more"
    ],
    "applicability": "future-glass",
    "replacementGuidance": "Use the live Hub renderer with isolated fixture callbacks for Canonical.",
    "gallery": true,
    "composition": {
      "page": "hub",
      "consumer": "app/agent/hub/hub-view.tsx",
      "renderedIn": "app/agent/hub/workspace/HubOperationalLive.tsx",
      "fixture": {
        "source": "app/dev/canonical/HubOperationalSpecimens.tsx",
        "exportName": "RiskOperationalSpecimen"
      }
    }
  },
  "hub-operational-mortgage": {
    "source": "components/hub/HubOperationalSection.tsx",
    "exportName": "HubOperationalSection",
    "variants": [
      "Future Glass"
    ],
    "states": [
      "populated",
      "empty",
      "many items",
      "collapsed",
      "expanded",
      "loading",
      "unavailable",
      "action fails",
      "confirmed expiry conflict",
      "estimated expiry conflict",
      "exchange date missing",
      "expired offer",
      "renewed offer"
    ],
    "ruleIds": [
      "contract.components",
      "contract.interaction"
    ],
    "dependencies": [
      "shared-action-buttons",
      "shared-count-badge",
      "shared-popover",
      "hub-triage-row-skeleton",
      "hub-triage-error",
      "hub-operational-accordion",
      "hub-operational-overflow",
      "hub-operational-drawer",
      "reminders-action-feedback",
      "hub-attention-property",
      "hub-attention-more"
    ],
    "applicability": "future-glass",
    "replacementGuidance": "Use the live Hub renderer with isolated fixture callbacks for Canonical.",
    "gallery": true,
    "composition": {
      "page": "hub",
      "consumer": "app/agent/hub/hub-view.tsx",
      "renderedIn": "app/agent/hub/workspace/HubOperationalLive.tsx",
      "fixture": {
        "source": "app/dev/canonical/HubOperationalSpecimens.tsx",
        "exportName": "MortgageOperationalSpecimen"
      }
    }
  },
  "hub-operational-filing": {
    "source": "components/hub/HubOperationalSection.tsx",
    "exportName": "HubOperationalSection",
    "variants": [
      "Future Glass"
    ],
    "states": [
      "populated",
      "empty",
      "many items",
      "collapsed",
      "expanded",
      "loading",
      "unavailable",
      "action fails"
    ],
    "ruleIds": [
      "contract.components",
      "contract.interaction"
    ],
    "dependencies": [
      "shared-action-buttons",
      "shared-count-badge",
      "shared-popover",
      "hub-triage-row-skeleton",
      "hub-triage-error",
      "hub-operational-accordion",
      "hub-operational-overflow",
      "hub-operational-drawer",
      "reminders-action-feedback",
      "hub-attention-property",
      "hub-attention-more"
    ],
    "applicability": "future-glass",
    "replacementGuidance": "Use the live Hub renderer with isolated fixture callbacks for Canonical.",
    "gallery": true,
    "composition": {
      "page": "hub",
      "consumer": "app/agent/hub/hub-view.tsx",
      "renderedIn": "app/agent/hub/workspace/HubOperationalLive.tsx",
      "fixture": {
        "source": "app/dev/canonical/HubOperationalSpecimens.tsx",
        "exportName": "FilingOperationalSpecimen"
      }
    }
  },
  "hub-operational-reviews": {
    "source": "components/hub/HubOperationalSection.tsx",
    "exportName": "HubOperationalSection",
    "variants": [
      "Future Glass"
    ],
    "states": [
      "populated",
      "empty",
      "many items",
      "collapsed",
      "expanded",
      "loading",
      "unavailable",
      "action fails"
    ],
    "ruleIds": [
      "contract.components",
      "contract.interaction"
    ],
    "dependencies": [
      "shared-action-buttons",
      "shared-count-badge",
      "shared-popover",
      "hub-triage-row-skeleton",
      "hub-triage-error",
      "shared-date-field",
      "hub-review-resume",
      "hub-review-withdraw",
      "hub-operational-accordion",
      "hub-operational-overflow",
      "hub-operational-drawer",
      "reminders-action-feedback",
      "hub-attention-property",
      "hub-attention-more"
    ],
    "applicability": "future-glass",
    "replacementGuidance": "Use the live Hub renderer with isolated fixture callbacks for Canonical.",
    "gallery": true,
    "composition": {
      "page": "hub",
      "consumer": "app/agent/hub/hub-view.tsx",
      "renderedIn": "app/agent/hub/workspace/HubOperationalLive.tsx",
      "fixture": {
        "source": "app/dev/canonical/HubOperationalSpecimens.tsx",
        "exportName": "ReviewsOperationalSpecimen"
      }
    }
  },
  "hub-operational-quiet": {
    "source": "components/hub/HubOperationalSection.tsx",
    "exportName": "HubOperationalSection",
    "variants": [
      "Future Glass"
    ],
    "states": [
      "populated",
      "empty",
      "many items",
      "collapsed",
      "expanded",
      "loading",
      "unavailable",
      "action fails"
    ],
    "ruleIds": [
      "contract.components",
      "contract.interaction"
    ],
    "dependencies": [
      "shared-action-buttons",
      "shared-count-badge",
      "shared-popover",
      "hub-triage-row-skeleton",
      "hub-triage-error",
      "hub-operational-accordion",
      "hub-operational-overflow",
      "hub-operational-drawer",
      "reminders-action-feedback",
      "hub-attention-property",
      "hub-attention-more"
    ],
    "applicability": "future-glass",
    "replacementGuidance": "Use the live Hub renderer with isolated fixture callbacks for Canonical.",
    "gallery": true,
    "composition": {
      "page": "hub",
      "consumer": "app/agent/hub/hub-view.tsx",
      "renderedIn": "app/agent/hub/workspace/HubOperationalLive.tsx",
      "fixture": {
        "source": "app/dev/canonical/HubOperationalSpecimens.tsx",
        "exportName": "QuietOperationalSpecimen"
      }
    }
  },
  "hub-operational-accordion": {
    "source": "components/ui/Accordion.tsx",
    "exportName": "Accordion",
    "variants": [
      "shared"
    ],
    "states": [
      "expanded",
      "collapsed",
      "focus"
    ],
    "ruleIds": [
      "contract.components",
      "contract.interaction"
    ],
    "dependencies": [],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the shared implementation in operational specimens.",
    "gallery": false
  },
  "hub-operational-overflow": {
    "source": "app/dev/components/align/hub/rows.tsx",
    "exportName": "Overflow",
    "variants": [
      "three-dot trigger with a circular hover surface", "action list", "anchored inline form (Files to review specimen)"
    ],
    "states": [
      "open",
      "closed",
      "keyboard navigation",
      "inline view",
      "back and focus return",
      "saving and recoverable failure",
      "reduced motion"
    ],
    "ruleIds": [
      "contract.components",
      "contract.interaction"
    ],
    "dependencies": [
      "shared-popover",
      "action-popover-surface"
    ],
    "applicability": "future-glass",
    "replacementGuidance": "Use the existing overflow renderPanel option for focused inline inputs. Keep the anchor stable, restore focus on Back, and retain values after save failure. Keep consequential confirmations separate.",
    "gallery": false
  },
  "hub-operational-drawer": {
    "source": "components/ui/GlassDrawer.tsx",
    "exportName": "GlassDrawer",
    "variants": [
      "shared"
    ],
    "states": [
      "open",
      "closed",
      "focus"
    ],
    "ruleIds": [
      "contract.components",
      "contract.interaction"
    ],
    "dependencies": [
      "shared-action-buttons"
    ],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the shared implementation in operational specimens.",
    "gallery": false
  },
  "hub-operational-compact-empty": {
    "source": "components/futureglass/states.tsx",
    "exportName": "CompactEmpty",
    "variants": [
      "shared"
    ],
    "states": [
      "positive",
      "neutral"
    ],
    "ruleIds": [
      "contract.components",
      "contract.interaction"
    ],
    "dependencies": [],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the shared implementation in operational specimens.",
    "gallery": false
  },
  "hub-review-resume": {
    "source": "components/transaction/ResumeFileModal.tsx",
    "exportName": "ResumeFileModal",
    "variants": [
      "Hub triage"
    ],
    "states": [
      "applicable Hub queue state"
    ],
    "ruleIds": [
      "contract.components"
    ],
    "dependencies": [],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse with the relevant Hub triage composition.",
    "gallery": false
  },
  "hub-review-withdraw": {
    "source": "components/transaction/WithdrawFileModal.tsx",
    "exportName": "WithdrawFileModal",
    "variants": [
      "Hub triage"
    ],
    "states": [
      "applicable Hub queue state"
    ],
    "ruleIds": [
      "contract.components"
    ],
    "dependencies": [],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse with the relevant Hub triage composition.",
    "gallery": false
  },
  "hub-triage-row-skeleton": {
    "source": "components/futureglass/states.tsx",
    "exportName": "RowSkeleton",
    "variants": [
      "Hub triage"
    ],
    "states": [
      "applicable Hub queue state"
    ],
    "ruleIds": [
      "contract.components"
    ],
    "dependencies": [],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse with the relevant Hub triage composition.",
    "gallery": false
  },
  "hub-triage-error": {
    "source": "components/futureglass/states.tsx",
    "exportName": "ErrorState",
    "variants": [
      "Hub triage"
    ],
    "states": [
      "applicable Hub queue state"
    ],
    "ruleIds": [
      "contract.components"
    ],
    "dependencies": [],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse with the relevant Hub triage composition.",
    "gallery": false
  },
  "shared-checkbox": {
    source: "components/ui/Checkbox.tsx",
    exportName: "Checkbox",
    variants: ["Hub exchange date confirmation"],
    states: ["unchecked", "checked", "disabled"],
    ruleIds: ["contract.components", "contract.interaction"],
    dependencies: [],
    applicability: "future-glass",
    replacementGuidance: "Reuse Checkbox for the confirmation gate in the exchange date editor.",
    gallery: false,
  },
  "hub-exchange-date-editor": {
    source: "app/dev/components/align/hub/rows.tsx",
    exportName: "ExchangeDateEditor",
    variants: ["Needs your attention", "Today's diary"],
    states: ["empty date", "confirmation required", "ready to save", "saving", "save failed"],
    ruleIds: ["contract.components", "contract.interaction"],
    dependencies: ["shared-date-field", "shared-checkbox", "shared-action-buttons"],
    applicability: "future-glass",
    replacementGuidance: "Use the shared inline editor to revise the expected exchange date. The picker, confirmation checkbox and right-aligned actions share a row when they fit. The actions wrap together below at narrower widths. The owning Hub card fixtures demonstrate the workflow.",
    gallery: false,
  },
  "person-picker": {
    source: "components/ui/PersonPicker.tsx",
    exportName: "PersonPicker",
    variants: ["Hub Unassigned"],
    states: ["closed", "open", "selected", "image", "initials", "job title", "role fallback", "disabled"],
    ruleIds: ["contract.components", "contract.interaction"],
    dependencies: ["shared-popover", "contact-avatar", "shared-action-buttons"],
    applicability: "future-glass",
    replacementGuidance: "Use PersonPicker for compact single-person selection. The caller supplies eligible people and owns persistence.",
    gallery: true,
  },
  "hub-card-attention": {
    "source": "app/dev/components/align/hub/CombinedAttentionCard.tsx",
    "exportName": "CombinedAttentionCard",
    "variants": [
      "Hub card", "Compact rows across all tabs"
    ],
    "states": [
      "populated",
      "empty",
      "loading",
      "error",
      "step confirmation",
      "hold extension",
      "Unassigned tab with its own count, empty, loading, unavailable and long queue states",
      "Unassigned hidden for viewers without assignment access",
      "assignee selection, loading, unavailable and no assignees",
      "survey and valuation confirmation",
      "circular Snooze, Chase, Log it, Confirm and Assign actions with hover and focus tooltips",
      "circular Add client, Take off hold, Extend, Acknowledge and Mark as done actions",
      "individual icon animations, reduced motion and compact centred action tooltips",
      "long survey and enquiry queues with a scroll-position fade on desktop and batches on phones",
      "preview count adapts to the adjacent diary and weather stack in the two-column layout",
      "short selected queue above an even diary and weather row at intermediate widths",
      "single-line heading with tabs below until both fit side by side",
      "focus moves after resolution and the short layout waits until the user leaves the queue"
    ],
    "ruleIds": [
      "contract.components"
    ],
    "dependencies": [
      "hub-attention-tabs",
      "hub-attention-requirement",
      "hub-attention-property",
      "hub-reminder-actions",
      "hub-attention-more",
      "hub-exchange-date-editor",
      "shared-inline-step-confirmation",
      "person-picker",
      "shared-date-field",
      "shared-checkbox",
      "shared-action-buttons"
    ],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the complete renderer for this page and pass scoped data through its existing adapter.",
    "composition": {
      "page": "hub",
      "consumer": "app/agent/hub/workspace/HubWorkspaceLive.tsx",
      "renderedIn": "app/dev/components/align/hub/OperationalWorkspace.tsx",
      "fixture": {
        "source": "app/dev/canonical/HubCardSpecimens.tsx",
        "exportName": "FullAttentionSpecimen"
      }
    },
    "gallery": true
  },
  "hub-card-diary": {
    "source": "app/dev/components/align/hub/TodaysDiaryCard.tsx",
    "exportName": "TodaysDiaryCard",
    "variants": [
      "Hub card",
      "Compact diary layout in wide, typical and narrow columns"
    ],
    "states": [
      "populated",
      "empty",
      "loading",
      "error",
      "single completion and single exchange", "all confirmed", "all not ready", "mixed readiness",
      "long addresses and missing photos", "slow, failed and blocked confirmation",
      "exchange and completion confirmation", "date editing and exchange recalculation",
      "daily snooze, undo and restore", "reduced motion"
    ],
    "ruleIds": [
      "contract.components"
    ],
    "dependencies": [
      "hub-attention-property",
      "hub-operational-overflow",
      "diary-positive-empty",
      "hub-exchange-date-editor",
      "shared-date-field",
      "shared-action-buttons"
    ],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the complete renderer for this page and pass scoped data through its existing adapter.",
    "composition": {
      "page": "hub",
      "consumer": "app/agent/hub/workspace/HubWorkspaceLive.tsx",
      "renderedIn": "app/dev/components/align/hub/OperationalWorkspace.tsx",
      "fixture": {
        "source": "app/dev/canonical/HubCardSpecimens.tsx",
        "exportName": "FullDiarySpecimen"
      }
    },
    "gallery": true
  },
  "hub-card-weather": {
    "source": "app/dev/components/align/hub/WeatherCard.tsx",
    "exportName": "WeatherColumn",
    "variants": [
      "Hub card"
    ],
    "states": [
      "forecast",
      "loading",
      "missing location",
      "unavailable",
      "postcode editor with cancel, clear, save and error"
    ],
    "ruleIds": [
      "contract.motion"
    ],
    "dependencies": ["shared-floating-label-input", "shared-action-buttons"],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the complete renderer for this page and pass scoped data through its existing adapter.",
    "composition": {
      "page": "hub",
      "consumer": "app/agent/hub/workspace/HubWorkspaceLive.tsx",
      "renderedIn": "app/dev/components/align/hub/OperationalWorkspace.tsx",
      "fixture": {
        "source": "app/dev/canonical/HubCardSpecimens.tsx",
        "exportName": "FullWeatherSpecimen"
      }
    },
    "gallery": true
  },
  "pipeline-weekly-exchanges": {
    source: "app/dev/components/align/hub/lower/PipelinePerformance.tsx", exportName: "WeeklyExchanges",
    variants: ["Interactive weekly columns"], states: ["selected week", "zero week", "no history"],
    ruleIds: ["contract.motion", "contract.dimensions"], dependencies: [], applicability: "future-glass",
    replacementGuidance: "Use the same rolling week boundaries as Pipeline. Expand the scale if the median exceeds the reference.", gallery: true,
  },
  "pipeline-compact-performance": {
    source: "app/dev/components/align/hub/lower/PipelinePerformance.tsx", exportName: "ComingUp",
    variants: ["Upcoming sales"], states: ["positive empty", "expanded sale preview", "partial closing value"],
    ruleIds: ["contract.motion", "contract.interaction", "contract.dimensions"], dependencies: ["shared-animated-number"],
    applicability: "future-glass", replacementGuidance: "Use the responsive Pipeline composition with matching sale previews. Zero counts are static. Show up to three files then link to the full list for larger groups.", gallery: false,
  },
  "pipeline-stage-dial": {
    source: "app/dev/components/align/hub/lower/PipelineDial.tsx", exportName: "PipelineDial",
    variants: ["compact Pipeline stage navigation"], states: ["selected stage", "drag selection", "stage without a note", "zero count", "all zero", "changing counts", "reduced motion"],
    ruleIds: ["contract.motion", "contract.dimensions", "contract.interaction", "contract.colour"], dependencies: ["shared-animated-number"],
    applicability: "future-glass", replacementGuidance: "Use inside PipelineBand at card content widths of 600px or less. Equal sectors navigate stages and preserve the supplied file destinations.", gallery: false,
  },
  "hub-card-pipeline": {
    "source": "app/dev/components/align/hub/lower/LowerWorkspace.tsx",
    "exportName": "PipelineBand",
    "variants": [
      "Wide stage columns", "Compact stage dial"
    ],
    "states": [
      "populated",
      "zero-count stage",
      "changing data",
      "progressor",
      "empty",
      "no exchange history",
      "unavailable"
    ],
    "ruleIds": [
      "contract.motion"
    ],
    "dependencies": [
      "pipeline-stage-chart",
      "pipeline-stage-dial",
      "pipeline-compact-performance",
      "pipeline-exchange-trend",
      "neutral-card-empty"
    ],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the complete renderer for this page and pass scoped data through its existing adapter.",
    "composition": {
      "page": "hub",
      "consumer": "app/agent/hub/hub-view.tsx",
      "renderedIn": "app/dev/components/align/hub/lower/LowerWorkspace.tsx",
      "fixture": {
        "source": "app/dev/canonical/PipelineSpecimens.tsx",
        "exportName": "FullPipelineSpecimen"
      }
    },
    "gallery": true
  },
  "hub-card-wins": {
    "source": "app/dev/components/align/hub/lower/LowerWorkspace.tsx",
    "exportName": "WinsCard",
    "variants": [
      "Hub card"
    ],
    "states": [
      "populated",
      "empty"
    ],
    "ruleIds": [
      "contract.components"
    ],
    "dependencies": [
      "shared-animated-number"
    ],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the complete renderer for this page and pass scoped data through its existing adapter.",
    "composition": {
      "page": "hub",
      "consumer": "app/agent/hub/hub-view.tsx",
      "renderedIn": "app/dev/components/align/hub/lower/LowerWorkspace.tsx",
      "fixture": {
        "source": "app/dev/canonical/LowerHubSpecimens.tsx",
        "exportName": "FullWinsSpecimen"
      }
    },
    "gallery": true
  },
  "hub-card-forecast": {
    "source": "app/dev/components/align/hub/lower/LowerWorkspace.tsx",
    "exportName": "ForecastCard",
    "variants": [
      "Analytics card"
    ],
    "states": [
      "populated",
      "empty",
      "unavailable"
    ],
    "ruleIds": [
      "contract.motion"
    ],
    "dependencies": [
      "exchange-forecast-bars",
      "neutral-card-empty"
    ],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the complete renderer for this page and pass scoped data through its existing adapter.",
    "composition": {
      "page": "hub",
      "consumer": "app/agent/hub/hub-view.tsx",
      "renderedIn": "app/dev/components/align/hub/lower/LowerWorkspace.tsx",
      "fixture": {
        "source": "app/dev/canonical/LowerHubSpecimens.tsx",
        "exportName": "FullForecastSpecimen"
      }
    },
    "gallery": true
  },
  "hub-card-service-split": {
    "source": "app/dev/components/align/hub/lower/LowerWorkspace.tsx",
    "exportName": "InsightCard",
    "variants": [
      "Service split desktop", "Compact breakdown", "Stacked breakdown"
    ],
    "states": [
      "populated",
      "restricted fees and agencies",
      "no agency breakdown",
      "zero fees, missing prices and long agency names",
      "empty"
    ],
    "ruleIds": [
      "contract.components"
    ],
    "dependencies": [
      "service-split-donut",
      "service-split-legend",
      "neutral-card-empty"
    ],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the complete renderer for this page and pass scoped data through its existing adapter.",
    "composition": {
      "page": "hub",
      "consumer": "app/agent/hub/hub-view.tsx",
      "renderedIn": "app/dev/components/align/hub/lower/LowerWorkspace.tsx",
      "fixture": {
        "source": "app/dev/canonical/LowerHubSpecimens.tsx",
        "exportName": "FullServiceSplitSpecimen"
      }
    },
    "gallery": true
  },
  "hub-card-clients": {
    source: "app/dev/components/align/hub/lower/ClientPortfolioCard.tsx",
    exportName: "ClientPortfolioCard",
    variants: ["owner", "see-all team member"],
    states: ["populated", "fees hidden", "zero fees", "missing rate", "partial values", "many agencies", "empty", "loading", "unavailable"],
    ruleIds: ["contract.components", "contract.content"],
    dependencies: ["neutral-card-empty", "shared-animated-number", "contact-avatar", "shared-stacked-bar", "shared-skeleton"],
    applicability: "future-glass",
    replacementGuidance: "Use the shared Clients renderer with server-scoped agency and fee data.",
    gallery: true,
    composition: {
      page: "hub",
      consumer: "app/agent/hub/hub-view.tsx",
      renderedIn: "app/dev/components/align/hub/lower/LowerWorkspace.tsx",
      fixture: { source: "app/dev/canonical/LowerHubSpecimens.tsx", exportName: "FullYourClientsSpecimen" },
    },
  },
  "hub-card-activity": {
    "source": "app/dev/components/align/hub/lower/LowerWorkspace.tsx",
    "exportName": "ActivityCard",
    "variants": [
      "Hub card"
    ],
    "states": [
      "populated",
      "empty"
    ],
    "ruleIds": [
      "contract.components"
    ],
    "dependencies": [
      "neutral-card-empty"
    ],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the complete renderer for this page and pass scoped data through its existing adapter.",
    "composition": {
      "page": "hub",
      "consumer": "app/agent/hub/hub-view.tsx",
      "renderedIn": "app/dev/components/align/hub/lower/LowerWorkspace.tsx",
      "fixture": {
        "source": "app/dev/canonical/LowerHubSpecimens.tsx",
        "exportName": "FullActivitySpecimen"
      }
    },
    "gallery": true
  }
};
