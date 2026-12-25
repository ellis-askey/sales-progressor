import { ENFORCED_RULES, MANUAL_RULES, CHART_PRESENTATION_RULES } from "@/app/dev/components/align/standards";

export type CanonicalRule = {
  id: string; discipline: string; title: string; text: string;
  status: "approved" | "superseded" | "pending";
  scope: "future-glass" | "review-only";
  supersedes: readonly string[];
};

const historicalIds: Readonly<Record<string, string>> = {
  "First look actions": "interaction.first-look-actions",
  "No automatic zoom on mobile": "interaction.no-automatic-zoom-on-mobile",
  "Capitalisation (sentence case)": "typography.capitalisation-sentence-case",
  "Emphasis via weight not colour": "typography.emphasis-via-weight-not-colour",
  "Tabular numerals on figures": "typography.tabular-numerals-on-figures",
  "Tokens, not hardcoded hex": "colour.tokens-not-hardcoded-hex",
  "Semantic consistency (one meaning)": "colour.semantic-consistency-one-meaning",
  "Destructive ≠ brand · attention ≠ danger": "colour.destructive-brand-attention-danger",
  "Spacing scale adherence": "spacing.spacing-scale-adherence",
  "Border is a token, not raw hex": "surfaces.border-is-a-token-not-raw-hex",
  "Material choice (glass warranted?)": "surfaces.material-choice-glass-warranted",
  "Nesting (no boxes-in-boxes)": "surfaces.nesting-no-boxes-in-boxes",
  "Elevation matches a named step": "surfaces.elevation-matches-a-named-step",
  "Reflow, don't shrink": "dimensions.reflow-don-t-shrink",
  "Container-aware, not viewport-only": "dimensions.container-aware-not-viewport-only",
  "No unnecessary horizontal overflow": "dimensions.no-unnecessary-horizontal-overflow",
  "Use additional width when it improves the workspace": "dimensions.use-additional-width-when-it-improves-the-workspace",
  "Equal-height composition, balanced bottoms": "dimensions.equal-height-composition-balanced-bottoms",
  "Visible focus on every interactive element": "interaction.visible-focus-on-every-interactive-element",
  "Distinct hover / press / selected states": "interaction.distinct-hover-press-selected-states",
  "Reduced-motion honoured": "interaction.reduced-motion-honoured",
  "Voice: no system self-reference, no hedging, sentence case": "content.voice-no-system-self-reference-no-hedging-sentence-case",
  "Canonical reuse, no local approximations": "content.canonical-reuse-no-local-approximations",
  "No dead or half-built controls (Law 13)": "content.no-dead-or-half-built-controls-law-13",
  "Distinguish six data conditions (never conflate)": "content.distinguish-six-data-conditions-never-conflate",
  "Zero-value is neutral, not success": "colour.zero-value-is-neutral-not-success",
  "Exact financial figures where known + space allows": "content.exact-financial-figures-where-known-space-allows",
  "Natural wording where space allows": "content.natural-wording-where-space-allows",
  "Standalone text actions: colour-hover, not underline": "interaction.standalone-text-actions-colour-hover-not-underline",
  "Dev-only controls never participate in layout": "content.dev-only-controls-never-participate-in-layout",
  "Operational milestone timelines": "surfaces.operational-milestone-timelines",
  "Timeline connector anatomy": "surfaces.timeline-connector-anatomy",
  "Reconcile each redesigned page in Canonical before final acceptance": "content.reconcile-each-redesigned-page-in-canonical-before-final-acceptance",
  "Rendered library ↔ application parity": "content.rendered-library-application-parity",
  "Weather colours are descriptive, not semantic": "colour.weather-colours-are-descriptive-not-semantic",
  "Future Glass and Current may coexist during gated review": "content.future-glass-and-current-may-coexist-during-gated-review",
  "Use the shared Future Glass popup material": "surfaces.use-the-shared-future-glass-popup-material",
  "Coordinate operational feedback through the Future Glass shell": "navigation.coordinate-operational-feedback-through-the-future-glass-shell",
  "Verify rendered colours in both themes": "colour.verify-rendered-colours-in-both-themes",
  "Keep shell feedback inside the top bar": "navigation.keep-shell-feedback-inside-the-top-bar",
  "Preserve shadows, glows and focus rings": "interaction.preserve-shadows-glows-and-focus-rings",
  "Keep floating controls visible and reachable": "interaction.keep-floating-controls-visible-and-reachable",
  "Property summaries identify the file once": "content.property-summaries-identify-the-file-once",
  "One canonical shell-layout token set": "navigation.one-canonical-shell-layout-token-set",
  "One navigation source of truth": "navigation.one-navigation-source-of-truth",
  "Shell chrome is genuine optical glass": "navigation.shell-chrome-is-genuine-optical-glass",
  "Redesigned shell is additive + gated, Current preserved": "navigation.redesigned-shell-is-additive-gated-current-preserved",
  "Shell presentation is shared dev↔app (no divergence)": "navigation.shell-presentation-is-shared-dev-app-no-divergence",
  "Top bar follows the selected curved geometry, not a floating rectangle": "navigation.top-bar-follows-the-selected-curved-geometry-not-a-floating-rectangle",
  "Contextual sections have ONE authoritative source": "navigation.contextual-sections-have-one-authoritative-source",
  "Deep-link where the page supports it; drive the page's state where it doesn't": "navigation.deep-link-where-the-page-supports-it-drive-the-page-s-state-where-it-doesn-t",
  "Contextual sections are hover-revealed, not a permanent sidebar": "navigation.contextual-sections-are-hover-revealed-not-a-permanent-sidebar",
  "Compact top bar, edge-attached; search + account live in the rail": "navigation.compact-top-bar-edge-attached-search-account-live-in-the-rail",
  "Top-bar controls are the actual canonical primitives": "navigation.top-bar-controls-are-the-actual-canonical-primitives",
  "One shared navigation material": "navigation.one-shared-navigation-material",
  "Collapse control is the recovered SidebarSimple, visible in both states": "navigation.collapse-control-is-the-recovered-sidebarsimple-visible-in-both-states",
  "Workspace identity ≠ personal account": "navigation.workspace-identity-personal-account",
  "Workspace content starts at the shell edges": "navigation.workspace-content-starts-at-the-shell-edges",
  "Inputs retain their material through interaction": "components.inputs-retain-their-material-through-interaction",
  "Search adopts the canonical refined-shadow treatment, keeps real behaviour": "navigation.search-adopts-the-canonical-refined-shadow-treatment-keeps-real-behaviour",
  "Intelligent rail height, no permanent default scrollbar": "navigation.intelligent-rail-height-no-permanent-default-scrollbar",
  "Contextual connector lives in its own indentation gutter": "navigation.contextual-connector-lives-in-its-own-indentation-gutter",
  "Navigation group labels are sentence case — no uppercase eyebrows": "navigation.navigation-group-labels-are-sentence-case-no-uppercase-eyebrows",
  "Theme control is the canonical ThemeSwitch, separate from the appearance switch": "navigation.theme-control-is-the-canonical-themeswitch-separate-from-the-appearance-switch",
  "Living-sky weather card: adapted reference motion, scoped + pausable": "motion.living-sky-weather-card-adapted-reference-motion-scoped-pausable",
  "Weather shows only genuine provider data, current ≠ forecast": "content.weather-shows-only-genuine-provider-data-current-forecast",
  "Enquiry ownership names the current solicitor and preserves handover confirmation": "content.enquiry-ownership-names-the-current-solicitor-and-preserves-handover-confirmation",
  "Selectable lists move a single neutral surface": "interaction.selectable-lists-move-a-single-neutral-surface",
  "Future Glass secondary controls share neutral materials": "components.future-glass-secondary-controls-share-neutral-materials",
  "Contact disclosure uses the canonical contact popover": "components.contact-disclosure-uses-the-canonical-contact-popover",
  "Make actionable missing information explicit": "interaction.make-actionable-missing-information-explicit",
  "Identity disclosure follows available width": "interaction.identity-disclosure-follows-available-width",
  "Dark disclosure and selection controls use the graphite ramp": "colour.dark-disclosure-and-selection-controls-use-the-graphite-ramp",
  "Property photo slots use the shared architectural-plan fallback": "components.property-photo-slots-use-the-shared-architectural-plan-fallback",
  "Dark operational disclosures use opaque neutral material": "surfaces.dark-operational-disclosures-use-opaque-neutral-material",
  "Selection controls expose the canonical interaction states": "components.selection-controls-expose-the-canonical-interaction-states",
  "Future Glass workspaces explicitly own their text and control palette": "surfaces.future-glass-workspaces-explicitly-own-their-text-and-control-palette",
  "Future Glass dark buttons use neutral graphite": "colour.future-glass-dark-buttons-use-neutral-graphite",
  "Operational segmented controls use the neutral travelling material": "interaction.operational-segmented-controls-use-the-neutral-travelling-material",
  "Sale-role avatar colours identify relationships": "colour.sale-role-avatar-colours-identify-relationships",
  "Actor-led activity uses two text roles": "typography.actor-led-activity-uses-two-text-roles",
  "Historical activity preserves event attribution": "content.historical-activity-preserves-event-attribution",
  "Canonical separates controls, compositions and workspace previews": "components.canonical-separates-controls-compositions-and-workspace-previews",
  "Grouped content places shared actions in the group header": "components.grouped-content-places-shared-actions-in-the-group-header",
  "Actor-led updates share the activity row anatomy": "components.actor-led-updates-share-the-activity-row-anatomy",
  "Standalone operational actions use quiet controls": "components.standalone-operational-actions-use-quiet-controls",
  "Task rows use the canonical completion and identity controls": "components.task-rows-use-the-canonical-completion-and-identity-controls",
  "Due dates use the shared scheduling popover": "interaction.due-dates-use-the-shared-scheduling-popover",
  "Daily task progress uses the scheduled workload": "components.daily-task-progress-uses-the-scheduled-workload",
  "Operational saves use shared shell feedback": "navigation.operational-saves-use-shared-shell-feedback",
  "Interactive summary counts are a single-choice filter": "interaction.interactive-summary-counts-are-a-single-choice-filter",
  "Future Glass workspace search uses the shared search shadow states": "interaction.future-glass-workspace-search-uses-the-shared-search-shadow-states",
  "Top nav owns page identification; the page body owns context": "navigation.top-nav-owns-page-identification-the-page-body-owns-context"
};

export const DISCIPLINE_CONTRACTS: readonly CanonicalRule[] = [
  {
    "id": "contract.typography",
    "discipline": "typography",
    "title": "Apply type roles in context",
    "text": "Use the approved role scale and numeral treatments. The 600 ceiling and 11px content minimum are defaults for Future Glass text. The existing 10px exception is limited to nonessential overline chrome. Brand marks and customer document or email previews retain their own approved specification.",
    "status": "approved",
    "scope": "future-glass",
    "supersedes": []
  },
  {
    "id": "contract.colour",
    "discipline": "colour",
    "title": "Resolve colour by role and appearance",
    "text": "Use neutral graphite for Future Glass secondary controls, semantic blue for information, and the approved graphite-to-slate material for popups. Resolve the account primary colour for Hub Chase and More results. Generic references to coral actions do not override an approved account-coloured variant. Review other surfaces against their existing variant before proposing a change.",
    "status": "approved",
    "scope": "future-glass",
    "supersedes": []
  },
  {
    "id": "contract.spacing",
    "discipline": "spacing",
    "title": "Maintain row alignment across mixed states",
    "text": "Share column anchors within a list when optional actions, status or identity are missing. Test mixed rows at the same width and allow explicit narrow reflow.",
    "status": "approved",
    "scope": "future-glass",
    "supersedes": []
  },
  {
    "id": "contract.surfaces",
    "discipline": "surfaces",
    "title": "Use the approved surface for each purpose",
    "text": "The Future Glass popup shell uses solid white or the approved dark graphite-to-slate material, including when portalled. Neutral interior palette is separate. Nested boundaries require a distinct content or interaction purpose and an approved treatment.",
    "status": "approved",
    "scope": "future-glass",
    "supersedes": []
  },
  {
    "id": "contract.iconography",
    "discipline": "iconography",
    "title": "Verify the computed accessible name",
    "text": "Use the approved icon family, weights and sizes. Named interactive icons need an actual computed name and correct state. Attribute presence is diagnostic only. Verify optical alignment visually.",
    "status": "approved",
    "scope": "future-glass",
    "supersedes": []
  },
  {
    "id": "contract.dimensions",
    "discipline": "dimensions",
    "title": "Define measured reflow boundaries",
    "text": "Use the shared shell's 1023px Future Glass cutover independently of the general 1024px layout breakpoint. Verify both sides of boundaries and constrain at container level. Preserve essential copy and actions. Truncate secondary text only in an approved constrained variant with full information available. Balance heights where comparison benefits without adding empty space. For compact-only property thumbnails, use the shared 36px thumbnail at a card content width of 527px or less.",
    "status": "approved",
    "scope": "future-glass",
    "supersedes": []
  },
  {
    "id": "contract.interaction",
    "discipline": "interaction",
    "title": "Verify the interaction contract",
    "text": "Match focus, dismissal, keyboard and touch behaviour to the control pattern. Check relevant pointer targets, including text-bearing controls, using the target-size minimum with documented applicable spacing or inline exceptions. Verify the real portalled state and focus return where required.",
    "status": "approved",
    "scope": "future-glass",
    "supersedes": []
  },
  {
    "id": "contract.content",
    "discipline": "content",
    "title": "Separate data meaning, request state and financial precision",
    "text": "Distinguish meaningful zero and confirmed empty from loading, unavailable (not configured or not provided) and failure (request or operation attempted and failed). Use exact values at the precision required by the surface. Whole-pound summaries may use moneyFull where approved; retain pence when material. Canonical registration is required for reusable components and interaction contracts. Ordinary semantic markup and genuinely unique composition structures may remain local.",
    "status": "approved",
    "scope": "future-glass",
    "supersedes": []
  },
  {
    "id": "contract.components",
    "discipline": "components",
    "title": "Choose by behaviour before choosing by appearance",
    "text": "Use links for navigation, tabs for in-place panels, a single-choice filter for queue classification and SelectableList for selectable records. Use a quiet text action for contextual operations, ghost controls for secondary actions that need that affordance and icon actions with an accessible name. Verify source, variant, dependencies and appearance. Document rejected candidates before proposing anything new.",
    "status": "approved",
    "scope": "future-glass",
    "supersedes": []
  },
  {
    "id": "contract.motion",
    "discipline": "motion",
    "title": "Use the shared motion implementation",
    "text": "CSS transitions use reduced-motion media rules; JavaScript animation uses the existing shared preference integration. Retarget changing values from the displayed state. Positive, neutral and filtered empty cards share the Hub entrance: the copy rises and fades while the icon tile pops in, including compact cards. Apply the same reduced-motion fallback. Development replay and state selectors sit outside the measured composition and may occupy the review chrome.",
    "status": "approved",
    "scope": "future-glass",
    "supersedes": []
  },
  {
    "id": "contract.navigation",
    "discipline": "navigation",
    "title": "Use the shared shell and feedback slots",
    "text": "Keep the optical rail and approved CSS material on the curved top bar. Use the top-bar feedback slot or the canonical overlay slot when the top bar is covered. Anchor contextual flyouts to the triggering item, keep them reachable in transit, support keyboard focus and dismiss when moving to another item without children. Place the existing sales visibility preference immediately below Search on eligible accounts. Use neutral travelling segments in the expanded and mobile rail, and a shared popover with the selected icon and short label in the collapsed rail. Derive the desktop workspace inset from the shared rail width and match their transition timing.",
    "status": "approved",
    "scope": "future-glass",
    "supersedes": []
  }
];

// Supersession is limited to the cited clause. Unaffected requirements continue
// to apply. Historical source text stays intact for Align and audit references.
export const CLAUSE_CLARIFICATIONS: Readonly<Record<string, readonly string[]>> = {
  "contract.colour": [
    "components.grouped-content-places-shared-actions-in-the-group-header"
  ],
  "contract.dimensions": [
    "dimensions.reflow-don-t-shrink",
    "dimensions.equal-height-composition-balanced-bottoms"
  ],
  "contract.content": [
    "content.distinguish-six-data-conditions-never-conflate",
    "content.exact-financial-figures-where-known-space-allows",
    "content.dev-only-controls-never-participate-in-layout"
  ],
  "contract.navigation": [
    "navigation.shell-chrome-is-genuine-optical-glass",
    "navigation.keep-shell-feedback-inside-the-top-bar"
  ]
};

const chartIds = ["scale", "coordinated-motion", "data-states", "inspection"] as const;

export const CANONICAL_RULES: readonly CanonicalRule[] = [
  ...DISCIPLINE_CONTRACTS,
  ...ENFORCED_RULES.map((rule): CanonicalRule => ({
    id: rule.id, discipline: rule.discipline, title: rule.label, text: rule.expected,
    status: "approved", scope: "review-only", supersedes: [],
  })),
  ...MANUAL_RULES.map((rule): CanonicalRule => ({
    id: historicalIds[rule.rule], discipline: rule.discipline, title: rule.rule, text: rule.why,
    status: "approved", scope: "future-glass", supersedes: [],
  })),
  ...CHART_PRESENTATION_RULES.map((text, index): CanonicalRule => ({
    id: `chart.${chartIds[index]}`, discipline: "motion", title: "Chart presentation", text,
    status: "approved", scope: "future-glass", supersedes: [],
  })),
  { id: "history.popup-blur", title: "Translucent Future Glass menus and popovers",
    text: "Earlier Future Glass treatment retained in decision history.", discipline: "surfaces",
    status: "superseded", scope: "future-glass", supersedes: [] },
  { id: "contract.surfaces.popup-material", title: "Future Glass popup material",
    text: MANUAL_RULES.find((rule) => rule.rule === "Use the shared Future Glass popup material")!.why,
    discipline: "surfaces", status: "approved", scope: "future-glass", supersedes: ["history.popup-blur"] },
];
