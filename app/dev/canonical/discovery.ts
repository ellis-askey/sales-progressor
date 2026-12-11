// Active discovery only. Historical approvals remain in the Align records.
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
  "shared-count-badge": {
    source: "components/ui/CountBadge.tsx",
    exportName: "CountBadge",
    variants: ["navigation", "collapsed rail overlay", "reminder status"],
    states: ["account primary", "urgent", "coming up", "neutral", "zero"],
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
    states: ["empty", "selected", "disabled", "minimum date"],
    ruleIds: ["contract.interaction", "contract.components"],
    dependencies: [],
    applicability: "shared",
    replacementGuidance: "Reuse the native DateField with an accessible name and the limits for the workflow.",
    gallery: true,
  },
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
    variants: ["account-coloured ghost"], states: ["rest", "hover", "pressed", "focused", "disabled"],
    ruleIds: ["contract.interaction", "contract.colour"], dependencies: [],
    applicability: "future-glass", replacementGuidance: "Use for Chase and its group or repeat labels. The adjacent status communicates urgency.", gallery: false,
  },
  "shared-action-buttons": {
    source: "components/arc/button/button.tsx", exportName: "Button",
    variants: ["neutral primary", "secondary", "ghost", "destructive", "accent outline"],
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
    variants: ["individual","bulk"],
    states: ["quick duration","custom date","optional reason","wake preview"],
    ruleIds: ["contract.components", "contract.interaction"],
    dependencies: ["shared-snooze-bell", "shared-popover", "shared-date-field", "shared-fixed-textarea", "shared-account-primary-button", "snooze-quick-choices"],
    applicability: "future-glass",
    replacementGuidance: "Try the individual and bulk triggers. Confirming only records a local preview result.",
    gallery: true,
  },
  "reminders-action-feedback": {
    source: "components/layout/futureglass/shell-feedback.tsx",
    exportName: "ShellFeedbackIsland",
    variants: ["top navigation"],
    states: ["pending","confirmed","blocked","partial success","sent","email handoff"],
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
    replacementGuidance: "Search the sample attention queue and combine it with the side filter.",
    gallery: true,
  },
  "shared-chase-drawer": {
    source: "components/chase/ChaseDrawer.tsx",
    exportName: "ChaseDrawer",
    variants: ["single chase","Chase all"],
    states: ["recipient available","missing recipient"],
    ruleIds: ["contract.components", "contract.interaction"],
    dependencies: [],
    applicability: "shared",
    replacementGuidance: "Inspect the shared composer with fixture data. Sending, contact writes and external handoffs are disabled.",
    gallery: true,
  },
  "shared-milestone-date-confirmation": {
    source: "components/milestones/ConfirmMilestoneDateModal.tsx",
    exportName: "ConfirmMilestoneDateModal",
    variants: ["exchange","completion"],
    states: ["today","earlier date"],
    ruleIds: ["contract.components", "contract.interaction"],
    dependencies: [],
    applicability: "shared",
    replacementGuidance: "Open the real date prompt for an exchange or completion. Confirming only triggers preview feedback.",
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
  "reminders-property-header": {
    source: "components/reminders/fg/RemindersCards.tsx",
    exportName: "ReminderPropertyHeader",
    variants: ["active reminders", "snoozed reminders"],
    states: ["collapsed", "expanded", "single reminder", "bulk actions"],
    ruleIds: ["contract.components", "contract.typography", "contract.motion"],
    dependencies: ["shared-snooze-bell", "shared-popover"],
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
    states: ["with recipient", "with context", "single action", "bulk group content"],
    ruleIds: ["contract.components", "contract.content"],
    dependencies: ["shared-snooze-bell", "contact-avatar", "shared-popover", "shared-account-chase-button", "reminders-snooze-menu"],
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
    variants: ["Future Glass Reminders search"],
    states: ["empty", "populated", "clear search", "hover", "keyboard focus"],
    ruleIds: ["contract.components", "contract.interaction"],
    dependencies: [],
    applicability: "future-glass",
    replacementGuidance: "Use SearchField inside the Reminders search context. Keep its hairline neutral through hover and focus, with graduated shadow and a forced-colour focus outline. The workspace owns the query and results.",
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
    states: ["estate agent", "sales progressor", "solicitor", "buyer", "seller", "mortgage broker", "unknown role", "unavailable image"],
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
      "compact"
    ],
    "states": [
      "idle",
      "pending work",
      "open"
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
      "shell"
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
      "page primary"
    ],
    "states": [
      "ready"
    ],
    "ruleIds": [
      "contract.navigation"
    ],
    "dependencies": [],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the listed export and variant in its documented context. Compare any proposed replacement against its state and interaction contract.",
    "gallery": true
  },
  "hub-attention-tabs": {
    "source": "app/dev/components/align/hub/CombinedAttentionCard.tsx",
    "exportName": "AttentionTabs",
    "variants": [
      "single choice"
    ],
    "states": [
      "selected",
      "unselected",
      "count",
      "urgency dot"
    ],
    "ruleIds": [
      "contract.components"
    ],
    "dependencies": [],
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
  "hub-attention-property": {
    "source": "app/dev/components/align/hub/rows.tsx",
    "exportName": "AttentionPropertyLink",
    "variants": [
      "two-line address"
    ],
    "states": [
      "default",
      "hover",
      "focus"
    ],
    "ruleIds": [
      "contract.typography"
    ],
    "dependencies": [],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the listed export and variant in its documented context. Compare any proposed replacement against its state and interaction contract.",
    "gallery": true
  },
  "hub-reminder-actions": {
    "source": "app/dev/components/align/hub/rows.tsx",
    "exportName": "ReminderRowActions",
    "variants": [
      "row actions"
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
    "variants": [
      "row overflow"
    ],
    "states": [
      "closed",
      "open",
      "dismissed"
    ],
    "ruleIds": [
      "contract.surfaces"
    ],
    "dependencies": [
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
    "source": "app/dev/components/align/hub/states.tsx",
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
    "source": "app/dev/components/align/hub/states.tsx",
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
    "source": "app/dev/components/align/hub/states.tsx",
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
  "hub-operational-section": {
    "source": "components/hub/HubOperationalSection.tsx",
    "exportName": "HubOperationalSection",
    "variants": [
      "Future Glass"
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
      "mixed loading and unavailable"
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
    "exportName": "OperationalQueueCard",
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
      "renderedIn": "components/hub/HubOperationalSection.tsx",
      "fixture": {
        "source": "app/dev/canonical/HubOperationalSpecimens.tsx",
        "exportName": "RiskOperationalSpecimen"
      }
    }
  },
  "hub-operational-mortgage": {
    "source": "components/hub/HubOperationalSection.tsx",
    "exportName": "OperationalQueueCard",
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
      "renderedIn": "components/hub/HubOperationalSection.tsx",
      "fixture": {
        "source": "app/dev/canonical/HubOperationalSpecimens.tsx",
        "exportName": "MortgageOperationalSpecimen"
      }
    }
  },
  "hub-operational-filing": {
    "source": "components/hub/HubOperationalSection.tsx",
    "exportName": "OperationalQueueCard",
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
      "renderedIn": "components/hub/HubOperationalSection.tsx",
      "fixture": {
        "source": "app/dev/canonical/HubOperationalSpecimens.tsx",
        "exportName": "FilingOperationalSpecimen"
      }
    }
  },
  "hub-operational-reviews": {
    "source": "components/hub/HubOperationalSection.tsx",
    "exportName": "OperationalQueueCard",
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
      "renderedIn": "components/hub/HubOperationalSection.tsx",
      "fixture": {
        "source": "app/dev/canonical/HubOperationalSpecimens.tsx",
        "exportName": "ReviewsOperationalSpecimen"
      }
    }
  },
  "hub-operational-quiet": {
    "source": "components/hub/HubOperationalSection.tsx",
    "exportName": "OperationalQueueCard",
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
      "renderedIn": "components/hub/HubOperationalSection.tsx",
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
      "action list", "anchored inline form (Files to review specimen)"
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
    "source": "app/dev/components/align/hub/states.tsx",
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
    "source": "app/dev/components/align/hub/states.tsx",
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
    "source": "app/dev/components/align/hub/states.tsx",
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
  "hub-card-attention": {
    "source": "app/dev/components/align/hub/CombinedAttentionCard.tsx",
    "exportName": "CombinedAttentionCard",
    "variants": [
      "Hub card"
    ],
    "states": [
      "populated",
      "empty",
      "loading",
      "error"
    ],
    "ruleIds": [
      "contract.components"
    ],
    "dependencies": [
      "hub-attention-tabs",
      "hub-attention-requirement",
      "hub-attention-property",
      "hub-reminder-actions",
      "hub-attention-more"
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
      "Hub card"
    ],
    "states": [
      "populated",
      "empty",
      "loading",
      "error"
    ],
    "ruleIds": [
      "contract.components"
    ],
    "dependencies": [
      "calendar-date-tile",
      "diary-positive-empty"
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
      "unavailable"
    ],
    "ruleIds": [
      "contract.motion"
    ],
    "dependencies": [],
    "applicability": "future-glass",
    "replacementGuidance": "Reuse the complete renderer for this page and pass scoped data through its existing adapter.",
    "composition": {
      "page": "hub",
      "consumer": "app/agent/hub/hub-view.tsx",
      "renderedIn": "app/dev/components/align/hub/OperationalWorkspace.tsx",
      "fixture": {
        "source": "app/dev/canonical/HubCardSpecimens.tsx",
        "exportName": "FullWeatherSpecimen"
      }
    },
    "gallery": true
  },
  "hub-card-pipeline": {
    "source": "app/dev/components/align/hub/lower/LowerWorkspace.tsx",
    "exportName": "PipelineBand",
    "variants": [
      "Hub card"
    ],
    "states": [
      "populated",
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
      "Hub card"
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
      "service-split"
    ],
    "states": [
      "populated",
      "restricted fees",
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
