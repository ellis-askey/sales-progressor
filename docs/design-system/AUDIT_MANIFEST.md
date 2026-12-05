# Component-library population audit — manifest

**The persistent coverage record for the exhaustive population audit** (brief:
"stock the existing library with everything that currently exists in TSP, so I
can compare implementations and canonicalise myself"). Read this at the start of
every audit session; update it at the end with confirmed progress only. It is
the single resume point — work continues across sessions from here.

Scope: agent + sales-progressor surface only. **Excludes** Command Centre, buyer
/ seller / broker / solicitor portals, Boardwalk, `/dev/*` + `app/agent/*`
preview pages, `/api`, public marketing/legal. This is **additive** — nothing in
the production app changes; the existing 111 entries, approvals and signed-off
flows stay intact.

Three things are measured **separately** (a route being audited does NOT mean
its components are catalogued, which does NOT mean the previews are verified):

1. **Discovery** — routes + implementation usages found from source.
2. **Catalogue population** — distinct implementations represented as live entries.
3. **Visual verification** — previews Ellis has actually looked at and confirmed.

---

## 1. Coverage dashboard (updated 2026-11-27 — Phase 1 CLOSE)

| Measure | Figure | Notes |
|---|---|---|
| **Routes — in scope** | 75 | 18 auth/onboarding · 1 hub · 11 file-detail tabs · 20 agent · 13 account · 12 business |
| Routes — discovered (inventory) | 75 / 75 | Full inventory captured (see §3). |
| Routes — audited (tree-walked) | ~16 flows **+ 11 file-detail tabs** | The `SIGNED_OFF` set + the whole file-detail surface (shell + 11 tabs), now tree-walked exhaustively (§4b). |
| **Implementation usages — discovered** | see §4 / §4b | §4 clusters + file-detail: `GlassCard` ~99 uses, `AgentBanner` ~8 banner wrappers, `Pill` + Avatar family throughout, `DateField` across milestone/reschedule/chase, 28+ domain modals/drawers, 5 journey renderers, 3 chat-bubble impls, emoji file-icons… |
| **Distinct implementations — identified** | **~220** (was ~120 + ~100 file-detail) | The §4 hotspots + the ~100 file-detail implementations (§4b). |
| **Already represented** (pre-audit) | 111 entries | All `approved`/`implemented`. Untouched. |
**Four counting dimensions, tracked separately + consistently (per Ellis 2026-11-27):**
| Dimension | Definition | Figure |
|---|---|---|
| **(A) Catalogue entries** | library rows (`COMPONENTS.length`) | **315** (111 pre-audit + **204 new**: 11 Phase 0 · 59 Phase 1 · 61 Phase 2 · 30 Phase 3 · 6 Phase 4 · 18 Phase 5 · 7 Phase 6 · **12 interaction-audit approved patterns** [`IA_ENTRIES`]) — mechanically counted, see §5c / §9 / §10 / §11 / §12 |
| **(B) Distinct file-detail implementations represented** | unique code implementations with a preview | **~100** (≈96 batches 1–9 + the 4 former blockers; enumerated §5c) |
| **(C) Variants + states rendered** | individual inspectable sub-previews | **~145** (incl. GlassCard's 30 configs + lens/cs documented, 5 journeys, 3 bubbles, 18 launchable modals/drawers, DictationMic 4 states, banner/milestone/checkpoint states…) |
| **(D) Usage instances** | times used across the app | per-cluster in §4 / §4b (GlassCard ~99, AgentBanner ~8 wrappers, Select ~217…) |
| **— File-detail distinct implementations (denominator, EXACT)** | the enumerated surface | **~102** (§4b) |
| **— Partially-populated entries** | **0** | No partial catalogued entry. |
| **— File-detail renderable outstanding** | **0** | Every renderable distinct implementation now has a preview. |
| **— File-detail GENUINE BLOCKERS (un-renderable)** | **0** | All 4 resolved in batch FILE10 (§6.0): ChainGeoMap → fixture representation; DictationMic + EmailPreviewFrame → real component mounted safely; LinkCard → catalogued as unreachable legacy. |
| **Overall Phase 1 file-detail population** | **100% — every discovered implementation has a disposition** | ≈100/102 represented as live/representation previews; the remainder are the documented GlassCard `lens`/`cs-…` limitations (§6.0). |
| **Live previews vs representations** | mount real vs exact-markup | **~17 live** (Phase 0: 11 + AgentBanner, GlassCard, AutoChaseCountdown, the launchable Modals/Drawers/Popovers that mount the real shells) / **~81 representations** (real sub-components — Pill, Avatar family, PropertyThumb, ProgressRing, DateField, Button — mounted inside) |
| **Previews visually verified by Ellis** | | **0 / 192 new** (70 Phase 0+1 · 61 Phase 2 · 30 Phase 3 · 6 Phase 4 · 18 Phase 5 · 7 Phase 6 — pending; the comprehensive visual review is now ready to run) |
| **Blockers / manual verification** | see §6 | |

---

## 2. Status + conformance model (added Phase 0)

Two **independent** axes on every entry (and now per-variant):
- **`status`** (review lifecycle): `not-reviewed → proposed → under-review → approved → implemented → deprecated`. Newly discovered implementations enter at **`not-reviewed`** and are **never auto-promoted**.
- **`conformance`** (what it IS, added this audit): `canonical` · `reimplementation` · `uncatalogued` · `mixed` · `unknown`. **`canonical` ≠ approved** — a shared primitive can be the canonical implementation and still be `not-reviewed`.

A variation added **beneath** an existing approved entry carries its **own** `status` + `conformance` (it never inherits the parent's approval), surfaced as per-chip tags in the EntryCard.

---

## 3. Route coverage (75)

Legend: **D** discovered · **A** audited (tree-walked + entries captured) · **V** verified by Ellis. `—` = not yet.

### Auth / onboarding (18)
| Route | D | A | V | Notes |
|---|:-:|:-:|:-:|---|
| /login | ✓ | ✓ | ✓ | Signed off. |
| /register | ✓ | ✓ | ✓ | Signed off (progression chooser flag-gated). |
| /forgot-password | ✓ | ✓ | ✓ | Signed off. |
| /reset-password | ✓ | ✓ | ✓ | Signed off. |
| /claim | ✓ | ✓ | ✓ | Landing signed off. |
| /claim/signup · login · confirm · decline | ✓ | — | — | Sub-pages not yet audited. |
| /invite/[token] (+ accept, password) | ✓ | ✓ | ✓ | Signed off (director). |
| /invite-negotiator/[token] (+ accept, password) | ✓ | ✓ | ✓ | Signed off (negotiator). |
| /move-invite/[token] | ✓ | — | — | Flag-gated `moveInvitesEnabled`. |
| /signup/complete · /signup/pending | ✓ | — | — | OAuth completion + join-request wait. |

### Hub (1)
| /agent/hub | ✓ | ✓ | ✓ | Signed off (flagship). |

### File detail — 11 tab segments (shell `app/agent/transactions/[id]/layout.tsx`, tabs `FileTabsChrome`)
| Tab | D | A | V | Notes |
|---|:-:|:-:|:-:|---|
| overview · setup · milestones(Activity) · reminders · chain · chase · todos · documents · messages · whatsapp · client-portal | ✓ | ✓ | — | **Phase 1: tree-walked exhaustively (§4b, ~100 impls). 6 catalogued, ~94 outstanding.** `setup` position-shifts; `chase`/`messages` gated; `activity`→redirect. Visual verification pending. |

### Agent pages (20)
| Route | D | A | V | Notes |
|---|:-:|:-:|:-:|---|
| /agent/transactions (All Files) | ✓ | ✓ | ✓ | Signed off. |
| /agent/chains | ✓ | ✓ | ✓ | Signed off. |
| /agent/enquiries | ✓ | ✓ | ✓ | Signed off. |
| /agent/work-queue (Reminders) | ✓ | ✓ | ✓ | Signed off. |
| /agent/comms | ✓ | ✓ | ✓ | Signed off. |
| /agent/automated-emails | ✓ | ✓ | ✓ | Signed off. |
| /agent/to-do · completions · analytics · solicitors · partners (+[kind]/[id]) · focus · whats-new · progressor-network · clients (+[agencyId]) · transactions/new · transactions/migrate | ✓ | — | — | Empty states signed off for some; populated pages not. Several gated (focus internal-only, progressor-network founder, clients owner, migrate allowlist). `/agent/messages` parked. |

### Account settings — agency (13)
| /agent/account + profile · security · team · billing · connections · connect-crm · chasing · client-portal · email-templates · emails · notifications · welcome-call | ✓ | — | — | **Phase 2.** (Connections/Connect-CRM/Security were just visually canonicalised in production, but NOT yet catalogued as library entries.) |

### Business settings — progression business (12)
| /agent/settings + business · profile · security · notifications · billing · chases · emails · email-templates · connections · client-portal · /agent/team | ✓ | — | — | **Phase 2.** Whole area flag-gated; owner-only tabs. Reuses several account v2 cards. |

---

## 4. Variation hotspots (the comparison clusters — mostly Phase 5)

Discovered usage counts + distinct implementations. "Repr." = already represented in the catalogue.

| Cluster | Distinct implementations (file) | Usages | Repr.? | Outstanding |
|---|---|---|---|---|
| **Empty-state heroes** | arc EmptyState · OnboardingHero · ~11 hand-copied heroes (agent/*EmptyState, transactions/AllFilesEmptyState, enquiries, analytics, progression/Clients, partners) · ui/EmptyState (Tailwind) · DrawerEmptyState · HubEmptyWelcomeCard | ~11 heroes | arc + OnboardingHero only | the ~11 copies + ui/EmptyState |
| **Card surfaces** | GlassCard component · raw .glass-card · .agent-glass* · AccountCard · account/v2 *Plain · LiquidLens | 99 / 119 / ~239 / — / ~12 / 42 | partly | AccountCard, v2 cards, raw glass |
| **Buttons** | arc Button · ui/Button · .agent-btn* · .account-btn* · .enq-btn* · .pbtn* · ccrm-btn · CommsButton · 214 inline | 109 / 19 / 182 files / 9 / 4 / 3 / 1 / 4 / 214 | arc + icon-btn + split | the families + inline tail |
| **Identity** | Avatar.tsx (Contact/User/Actor) · AvatarStack · ~40 hand-rolled initials · PropertyThumb · UploadablePropertyThumb | — / — / ~40 / 53 / — | **Avatar now repr. (Phase 0)**; PropertyThumb repr. | the ~40 initials circles |
| **Count indicators** | CountBadge · CountChip · CountPill · Pill(dot) · arc Badge(dot) · StatusBadge(Tailwind) | high | mostly repr. | StatusBadge legacy |
| **Modals / overlays** | ui/Modal · ui/Drawer · ui/Popover/AnchoredPanel · 28 createPortal · domain modals/drawers | 16 / 3+ / 8+ / 28 | **Modal/Drawer/Popover now repr. (Phase 0)** | 28 bespoke + domain overlays |
| **Inputs** | LabelInput · Select · DateField · PriceField · PriceInput · .account-input · .agent-input · 167 raw | 54 / 217 / 49 / 10 / 14 / 9 / 52 / 167 | **Select/DateField/Price×2 now repr. (Phase 0)**; LabelInput repr. | raw inputs, account/agent-input |
| **Tabs / segmented** | GlassTabs · SegmentedSwitch · arc segmented-control · SearchTabsBar · TodoTabs · FileTabsChrome · PropertyFileTabs | 6 / 13 / 17 / 3 / 9 / 8 / 12 | **SegmentedSwitch now repr. (Phase 0)**; others repr. | FileTabsChrome, PropertyFileTabs |
| **Journey / steppers** | StageBar · MilestoneTimelineStrip · ChaseTimeline · ChainStepTicks · ChainMiniMap · NumberedTimeline · StepDots · ProgressBar/Ring | — | **NumberedTimeline now repr. (Phase 0)**; most repr. | MilestoneTimelineStrip, ChaseTimeline |
| **Motion** | arc motionTokens (98 files) · 5 bespoke framer · auto-animate · CSS duration sprawl (140/160/150/180ms…) | — | partly | the CSS duration variation |
| **ccrm-* mini-system** | ConnectCrmPanel ~25 own classes | 1 file | no | the whole mini-system |

---

## 4b. File-detail surface inventory (Phase 1 — ~100 distinct implementations)

Exhaustively tree-walked from source (shell + 11 tabs). Legend: **M** = mounts
in isolation (live-preview candidate) · **R** = representation (session/DB/context
coupled) · **✓cat** = catalogued this batch.

### Shell (~19)
FileShell orchestrator (R) · FileTabsChrome tab bar + sliding underline + scroll chevrons + portal-glow (R) · **PropertyHero** ×2 (light agent + dark progressor) (R, many constituents) · **MilestoneTimelineStrip** (R) **✓cat** (journey group) · SidebarPanel → AgentFileSidebar (5 cards: Sale-health/Key-dates/Agent/Fees/Quick-links) (R) · **AgentBanner** (M) **✓cat** + the 7 banner wrappers (OnHold/Relist/ReviseExchange/FileHealth/ChainSetupFailed/ExchangeDayReady/ExchangeStageBanner) · ReconcileLater prompt (bespoke, non-AgentBanner) (R) · god-mode banner + view-as banner (R) · ExchangeDayControl (M-ish) · **GlassCard** (M) **✓cat** · PanelSkeletons ×3 · DemoFileMarker · AgentDemoHeroControls · ConfirmReviewTray · StickyLayer. Identity: UserAvatar (hero/sidebar) + service-type pill (In-house/TSP/business) + managing-agent slot.

### Overview tab (~6 core + ~14 sub-panels)
OverviewPanel (R) · **NextActionCard**/Consumer — state-glyph + action buttons + snooze + Up-next queue (R) · NextMilestoneWidget (legacy, R) · CheckpointsCard/Panel — status dot + identity chips + Popover overflow + composer (R) · EnquiryTrackerPanel — status chip + court-aware actions + history (R) · ClientMortgageExpiryCard (R). Sub-panels (all R): PeoplePanel, ContactsSection, SolicitorSection, BrokersSection, HousingAssociationSection, ProfessionalsList, ClientOwnBrokerRow, BrokerContactsList, PropertyChainCard, ExchangePushPanel, ActivityNotesCard, RiskScoreWidget, PropertyIntelCard, ChainReconnectPrompt.

### Setup tab (1 + ~8 sub-renderers)
FileSetupChecklist (R) — ProgressRing (catalogued) + accordion rows + inline editors (photo/details/date) + RelationalCard (PersonValue/StatusRow) + PortalRosterRow (per-client invite status) + RelationalEmpty.

### Client-portal tab (1 + 3)
ClientPortalPreview (R) — phone-bezel iframe + client switcher (sliding pills / ClientSwitcherDropdown Popover) + InviteCard + ResendList + liquid-spring full-screen.

### Milestones/"Activity" tab (~19)
StepsPanel (R) · **MilestonePanel** — side toggle (AvatarStack) + weighted progress bar + section accordions + skipped (R) · **MilestoneRow** (1283 lines — richest: state dot, chip row, completed disclosure, inline confirm form, SlideToConfirm mobile) (R) · ExchangeStageBanner (M) · **ReconciliationDrawer** (createPortal, drawer↔modal) (R) · UndoMilestoneModal (M-ish) · ExchangeCelebration (canvas confetti + 4-node stepper, modal↔sheet) (R) · NotRequiredRow · SurveyBooking/SurveyEmail/ChangeBookingDate/SurveyNrConfirm/Mortgage modals (R). Activity: ActivityPanel (R) · ActivityTab · **ActivityTimeline** (1527 lines — filter bar, milestone/comm cards, NoteThread, DeliveryDot, edit forms) (R) · AddNote/LogUpdate/PasteWhatsApp/VoiceNote/DraftForEveryone panels · EmailConversationDrawer · SentEmailModal.

### Chain tab (~16)
ChainTabLoader/Panel (R) · **ChainView** (1870 lines — view switch, email-chain, cascade cards, empty/permission states) (R) · **ChainMapPanel** — PanelRow (numbered pin + PropertyThumb + status + progress overshoot + badges) + TreeRow rails + RowMenu Popover + InsertStrip + ChainCardExpand (R) · **AddNodeDrawer** (z-2000, stub vs self-link, ghost autocomplete) (R) · **ChainStepTicks** (9-step drag-scroll) (M) **✓cat** (journey group) · ChainNodeSteps · ChainSidePanel (right rail, side toggle, mini-steps) (R) · ChainCard (workspace) · **ChainMiniMap** (SVG map) (M) · LinkCard + ChainCardExpand + connectors (flag-dead on tab) · ChainEmailModal · ChaseNeighbourDrawer · ChainGeoMap (WebGL) · ViewChainButton · CountChip + MetaStatRow (M).

### Reminders tab (~12)
RemindersTabPage (R) · **AgentRemindersList** (1730 lines — sticky filter bar, 4 section groups, FileCardShell, SplitFileCard, SnoozedFileCard, EnquiryEscalationCard) (R) · **AutoChaseCountdown** (live ticker) (M) · **StatusPill** + status-pills (UrgencyPill/BlocksExchangePill/SidePill/ManualPill/FallbackPill) (M) · ConfirmMilestoneDateModal (M-ish) · ChaseSplitButton (M) · SnoozeMenu (Popover, M-ish) · AutoChasePreviewModal · AddClientEmailModal · AddFirmModal · ChaseDrawer · ExchangeToCompletionCard · FileAlertsStrip (work-queue, not on tab).

### Chase tab (~11)
ChaseTimelinePanel (R) · **ChaseTimeline** (640 lines — 2-col, StatCard row, thread list, detail, escalation path, container-query responsive) (R) · ThreadCard + StateChip (Pill) · UpNext section/card/pager · EventRow/FutureRow (category icons + delivery-status chip) · **ActorIdentity** (system bolt / UserAvatar / ContactAvatar) · EscalationPath · **SentEmailModal** (modal↔bottom-sheet, sandboxed iframe) (R) · NextChaseControl (inline email editor + EmailPreviewFrame + DictationMic) (R) · RescheduleChaseControl (Popover + AnimatedClock) (M-ish).

### Todos tab (~8)
ToDoPanel (R) · ManualTaskList (3 perspective cards + DoneDisclosure) (R) · **ManualTaskCard** (checkbox + pills + reschedule Popover + reveal/flash/exit motion) (R) · AddManualTaskForm (bespoke property dropdown + SegmentedControl + DateField) (R) · PossiblePromisesPile · shared Card / AccordionBody / Pill surfaced here.

### Documents tab (3) — fills the empty **uploads** category
DocumentsPanel (R) · **DocumentsList row + emoji file-type icon** (R) **✓cat** · **AgentDocumentUpload** (createPortal modal + file input, hardcoded light hex) (R) **✓cat**.

### Messages tab (1, pilot-gated) + WhatsApp tab (5)
StaffMessagesTab (side switcher + **bubbles** + composer) (R) · WhatsAppCloudPanel + **CloudConversation** (bubbles + delivery Ticks + todo-tag + 24h window) (R) · guide-to-connect empty (R) · WhatsAppPanel legacy · **WhatsAppChat** (bespoke green transcript + bubbles) (R). → the **3 chat-bubble implementations** grouped + catalogued **✓cat**.

### Cross-cutting shared primitives surfaced (mountable; several still uncatalogued → candidates for next batch)
Pill (likely catalogued) · Avatar family (catalogued Phase 0) · DateField (catalogued Phase 0) · Card (`ui/Card`) · AccordionBody · AnimatedClock · AnimatedTick · SlideToConfirm · CountChip · MetaStatRow · StageBar · StatusPill/status-pills · ExchangeStageBanner · AutoChaseCountdown · BloomStage/TabEnter (the data-bloom entrance: `opacity0 + translateY(32px) + blur(12px)` → `520ms cubic-bezier(0.25,0,0,1)`, per-block delay `min(i,14)*50ms`) · AgentToaster (catalogued).

### Motion configs discovered (for the motion foundation)
BloomStage 520ms cubic-bezier(0.25,0,0,1) · agent-modal-in / agent-drawer-in 240ms cubic-bezier(0.25,0,0,1) · Popover agent-dropdown 140ms · hero photo 560/460ms cubic-bezier(0.4,0,0.2,1) · milestone unlock 900ms · ExchangeCelebration confetti 3000ms + pop 240ms cubic-bezier(0.16,1,0.3,1) · ChainStepTicks node 130ms + drag >4px · recon chip springy cubic-bezier(0.34,1.56,0.64,1) 180ms · toast enter 200ms cubic-bezier(0,0,0.2,1) · AutoChaseCountdown setInterval 1s · CloudConversation poll 12s. (A dedicated motion-duration comparison is a Phase-5 item.)

---

## 5. Newly catalogued — Phase 0 (+11, all `not-reviewed`)

The already-built-but-uncatalogued shared primitives, live previews:

| Entry id | Category | Conformance | Component | Preview |
|---|---|---|---|---|
| p0-select | selects | canonical | ui/Select (~217) | live |
| p0-datefield | datetime | canonical | ui/DateField (~49) | live |
| p0-modal | modals | canonical | ui/Modal primitive | live (launch) |
| p0-drawer | drawers | canonical | ui/Drawer primitive | live (launch) |
| p0-popover | drawers | canonical | ui/Popover + MenuItem | live (opens) |
| p0-tooltip | tooltips | canonical | ui/Popover Tooltip | live (hover) |
| p0-segmented-switch | tabs | **unknown** | ui/SegmentedSwitch (vs arc segmented-control) | live |
| p0-numbered-timeline | progress | canonical | ui/NumberedTimeline | live |
| p0-price-field | text-inputs | **unknown** | ui/PriceField (vs PriceInput) | live |
| p0-price-input | text-inputs | **unknown** | ui/PriceInput (vs PriceField) | live |
| p0-avatar | **identity** (new cat.) | canonical | ui/Avatar family | live (4 variants) |

Plus: additive type extension (`Conformance` + per-variant status/conformance), the EntryCard conformance chip + per-variant tags, and one new additive category **identity**.

## 5b. Newly catalogued — Phase 1 first batch (+6, all `not-reviewed`)

| Entry id | Category | Conformance | Component(s) | Preview |
|---|---|---|---|---|
| f1-agent-banner | notifications | canonical | AgentBanner + 7 file banner wrappers | **live** (5 kinds) |
| f1-glass-card | cards | canonical | GlassCard (vs raw .glass-card / .agent-glass) | **live** |
| f1-document-row | uploads | canonical | DocumentsList row + emoji file-icon | representation |
| f1-document-upload | uploads | canonical | AgentDocumentUpload (file input + modal) | representation |
| f1-message-bubbles | rows | **unknown** | StaffMessages / WhatsApp Cloud / legacy WhatsApp | representation (3 variants) |
| f1-journey-renderers | progress | **unknown** | MilestoneTimelineStrip / StageBar / ChainStepTicks / ExchangeCelebration / ChainMiniMap | representation (3 of 5 rendered) |

Fills the previously-empty **uploads** category and captures the two biggest "multiple-implementations" findings (3 chat bubbles, 5 journey renderers) as grouped, inspectable comparisons with per-variant conformance. ~94 of the file-detail implementations (§4b) remain **outstanding** — the DB/session-coupled composites + domain modals/drawers, continued in later batches.

---

## 5c. Phase 1 — the exact catalogue (59 entries, all `not-reviewed`)

> 55 file-detail entries (table below) **+ 4 blocker-resolution entries** (batch
> FILE10, §6.0): `f1-chain-geomap`, `f1-dictation-mic`, `f1-email-preview-frame`,
> `f1-link-card`. Phase-1 total **59**; catalogue total **181**.


The complete, mechanically-enumerated Phase-1 entry list (`id` → name). Every
one carries `status: not-reviewed`; several are **grouped** entries that bundle
more than one distinct implementation as per-variant/per-state previews (noted).
Counts toward dimension **A** (entries) and **B** (distinct impls).

| # | id | Name | Distinct impls bundled |
|---|---|---|---|
| 1 | f1-agent-banner | AgentBanner (file banner family) | 1 (+5 kind variants, 7 wrappers) |
| 2 | f1-glass-card | GlassCard (surface) | 1 (+30 variant configs) |
| 3 | f1-document-row | Document row + file-type icon | 1 |
| 4 | f1-document-upload | Document upload (file input + modal) | 1 |
| 5 | f1-message-bubbles | Chat message bubbles | **3** (Staff / WhatsApp Cloud / legacy) |
| 6 | f1-journey-renderers | Journey / stepper / timeline renderers | **5** (TimelineStrip / StageBar / ChainStepTicks / ExchangeCelebration / ChainMiniMap) |
| 7 | f1-service-pill | Service-type pill (hero) | 1 |
| 8 | f1-managing-agent | Managing-agent identity (hero) | 1 |
| 9 | f1-next-action | NextActionCard | 1 |
| 10 | f1-checkpoint-row | Checkpoint row | 1 (+3 states) |
| 11 | f1-setup-checklist | FileSetupChecklist | 1 |
| 12 | f1-milestone-row | MilestoneRow (steps) | 1 (+4 states) |
| 13 | f1-sidebar-health | Sale-health card | 1 |
| 14 | f1-undo-modal | UndoMilestoneModal | 1 (launchable) |
| 15 | f1-autochase-countdown | AutoChaseCountdown | 1 (**live ticker**) |
| 16 | f1-reminder-statuspills | Reminder status pills | 1 family (Urgency/Blocks/Side/Manual/Fallback) |
| 17 | f1-delivery-ticks | Delivery status | **2** (ticks / dot) |
| 18 | f1-chase-event-row | Chase/activity event row | 1 |
| 19 | f1-manual-task-card | ManualTaskCard | 1 (+2 states) |
| 20 | f1-chain-panelrow | ChainMapPanel row | 1 |
| 21 | f1-property-hero | PropertyHero (header) | 1 |
| 22 | f1-hero-status-pill | Status / track pill (hero) | 1 |
| 23 | f1-sidebar-cards | File sidebar cards | **4** (key-dates / agent / fees / quick-links) |
| 24 | f1-enquiry-tracker | EnquiryTrackerPanel | 1 |
| 25 | f1-client-portal-preview | ClientPortalPreview | 1 |
| 26 | f1-chase-stat-tiles | Chase overview stat tiles | 1 |
| 27 | f1-escalation-path | EscalationPath | 1 |
| 28 | f1-milestone-modals | Milestone modals | ~5 (launchable group) |
| 29 | f1-file-status-modals | File-status modals | ~4 (Withdraw/Relist/ReviseExchange/SwitchService) |
| 30 | f1-file-drawers | File drawers | ~4 (Reconciliation/AddNode/EmailConversation/Chase) |
| 31 | f1-sent-email-modal | SentEmailModal | 1 (launchable) |
| 32 | f1-snooze-menu | SnoozeMenu | 1 (launchable popover) |
| 33 | f1-chase-support-modals | Chase support modals | ~3 (AutoChasePreview/AddFirm/AddClientEmail) |
| 34 | f1-activity-timeline | ActivityTimeline | ~4 constituents (filter bar / milestone card / comm card / NoteThread) |
| 35 | f1-chain-view | ChainView body | ~2 (view-switch / cascade cards) |
| 36 | f1-staff-messages | StaffMessagesTab | 1 |
| 37 | f1-whatsapp-chat | WhatsAppChat (legacy transcript) | 1 |
| 38 | f1-add-task-form | AddManualTaskForm | 1 |
| 39 | f1-chain-sidepanel | ChainSidePanel rail | 1 |
| 40 | f1-chase-thread-constituents | Chase thread constituents | ~2 (StatCard / StateChip+ThreadCard) |
| 41 | f1-setup-relational | Setup relational rows | ~2 (people / portal roster) |
| 42 | f1-special-banners | Special banners | **3** (reconcile / god-mode / view-as) |
| 43 | f1-bloom-entrance | Bloom entrance (tab load-in) | 1 |
| 44 | f1-exchange-celebration | ExchangeCelebration | 1 (launchable) |
| 45 | f1-overview-people | Overview people & professional sections | ~3 |
| 46 | f1-overview-cards | Overview sub-cards | ~4 |
| 47 | f1-whatsapp-cloud | WhatsAppCloudPanel | 1 |
| 48 | f1-possible-promises | PossiblePromisesPile | 1 |
| 49 | f1-hero-controls | Hero controls & file markers | ~3 |
| 50 | f1-panel-skeletons | Panel skeletons (loading) | 1 |
| 51 | f1-chase-inline-controls | Chase inline controls | ~2 (NextChaseControl / RescheduleChaseControl) |
| 52 | f1-activity-composers | Activity composers | ~2 (launchable) |
| 53 | f1-overview-remaining | Overview — remaining sections | ~3 |
| 54 | f1-exchange-day-control | ExchangeDayControl | 1 (+3 states) |
| 55 | f1-chain-node-steps | ChainNodeSteps (their steps) | 1 |

**Reconciling B (distinct implementations represented).** Expanding the grouped
rows above sums to **≈96** distinct file-detail implementations represented, against
the §4b denominator of **~102**. The honest note: **A (177 entries) and the new
split (66 = 11 Phase 0 + 55 Phase 1) are exact — mechanically counted**; **B is an
enumerated rollup** that moves a little with how finely a grouped entry is sliced
(e.g. "5 journey renderers" is one entry but five implementations). It is not a
figure that can be made as precise as the entry count, and is presented as such.

**The ~6 gap (102 − 96)** is the **4 genuine blockers** below (§6) plus ~2 niche
overlays (OnwardMatchOverlay, ConfirmReviewModal) that are covered by the
launchable modal-group pattern rather than given standalone rows. **No renderable
file-detail implementation is outstanding.**

## 6. Blockers & manual verification

### 6.0 The 4 former blockers — RESOLVED (per Ellis, 2026-11-27) · batch FILE10

All four now have an entry (`not-reviewed`). **No genuine blocker remains in Phase 1.**

| Implementation | Resolution | Entry id | Preview |
|---|---|---|---|
| **ChainGeoMap** (`components/chain/ChainGeoMap.tsx`) | **Fixture representation** — synthetic backdrop, fictional pins + chain connections, real shared palette (`chain-map-shared.ts`, no maplibre). **No live tile / geocode / route requests.** Clearly flagged in-preview as a fixture. | `f1-chain-geomap` | representation (flagged) |
| **DictationMic** (`components/dictation/DictationMic.tsx`) | **Real component mounted** for idle + recording — no mic requested (no-op toggle, null analyser → quiet-baseline waveform, pulse-ring keyframe animates). All supported states shown/noted: idle, listening, unsupported (hidden → null), denied (mic returns to idle; surfaced via `onError`). No "processing" state exists in this implementation (noted). | `f1-dictation-mic` | **real** (idle+listening) + state notes |
| **EmailPreviewFrame** (`components/email/EmailPreviewFrame.tsx`) | **Real component mounted** with representative fictional email HTML. Safe: sandbox is `allow-same-origin` only (no scripts); no email generated/sent; no customer data. | `f1-email-preview-frame` | **real** |
| **LinkCard** (`components/chain/LinkCard.tsx`) | **Catalogued as unreachable legacy** — faithful representation + an in-preview "unreachable" flag; source ref + the `USE_COMPACT_TIMELINE = true` gate (`ChainDrawer.tsx:1215`; LinkCard tree renders only in the `=== false` branch) documented in the entry. **NOT marked deprecated, NOT removed, production untouched** — lifecycle decision left to Ellis. Its still-used exported helpers (ChainCardExpand etc.) noted as live. | `f1-link-card` | representation (flagged legacy) |

> **LinkCard reachability — verified 2026-11-27 (resolving the `false`/`true` wording).** Both prior descriptions are correct and consistent. The source: [`ChainDrawer.tsx:1215`](../../components/chain/ChainDrawer.tsx) declares `const USE_COMPACT_TIMELINE = true;`, and line 1761 renders `{USE_COMPACT_TIMELINE ? <compact ChainMapPanel tree> : <LinkCard tree>}`. So the LinkCard tree lives in the **`else` (i.e. `USE_COMPACT_TIMELINE === false`) branch** — the original "unreachable behind `=false`" named that branch condition. Because the const is **hard-set to `true`**, that branch is never taken — the latest "`=true`" named the flag's value. Net: **the flag is `true`, the LinkCard branch requires `false`, therefore the LinkCard component render is unreachable** in the shipped app. (Its exported helpers — ChainCardExpand, isChainCardExpandable, chainStatusMeta, chainWithdrawalBadges — are still imported by the live compact path; only the `LinkCard` component render is dead.) No production change; no lifecycle decision taken.

**GlassCard `lens` + `cs-…` — accounted for (documented limitations).** The 30 built-in variants (v00–v29) are grid-rendered. The two remaining pick values are documented in-preview beneath the grid, with reasons: **`lens`** is a live `LiquidLens` SVG-displacement optical material (not a CSS class — `useGlassTag` returns `lens:true`), a protected forward-design foundation inspectable at the Liquid Glass showroom (`/dev/design-system`, `/dev/updates-glass`); not duplicated into a 30-tile grid (heavy per-element SVG filter). **`cs-…`** are DB-stored Design-Lab recipes whose `.glass-cs-…` rule is injected at runtime, so a `cs-…` pick has no static styling in `/dev` — the identical wrapper mechanism (pick → `classFor` → class on `data-glass-variant`) is exactly what the v00–v29 grid demonstrates.

### 6.1a Preview safety — the sandbox is hard-isolated (2026-11-27, Ellis-requested)

**Investigation.** The gallery mounts REAL production components; many wire their controls to real Next.js **server actions** (profile, change-password, sessions, progression-clients, chase prefs, portal, signature, team…) and some to mutating **`/api/*`** calls (avatar / agency-logo uploads, IMAP, explain-email) or external services. A server action in Next 16 is a POST to the route carrying a `Next-Action` header. **A session guard does NOT make this safe for an authenticated, authorised viewer** (e.g. a director browsing `/dev/components`): their session passes the guard, so clicking Save / Delete / Invite / Send / Connect would execute the real action against real data. Confirmed as a genuine hole — not mitigated by auth alone.

**Isolation built (dev-only, inside the approved boundary).** [`app/dev/components/_ds/SafePreviewGuard.tsx`](../../app/dev/components/_ds/SafePreviewGuard.tsx) wraps the workspace ([`app/dev/components/page.tsx`](../../app/dev/components/page.tsx)) and, in the browser, patches `window.fetch`, `XMLHttpRequest` and `navigator.sendBeacon` for the lifetime of the page to **block every mutating/outbound request before it leaves the tab**, returning a benign stub:
- any request with a **`Next-Action`** header → blocked (all server actions) → a minimal Flight `0:null\n` stub so the action resolves to `null` without a parse error;
- any **mutating** (POST/PUT/PATCH/DELETE) same-origin **`/api/**`** request → blocked → `200 {ok:true,sandbox:true}` (optimistic UIs show "saved" with no write);
- any **cross-origin** request (Stripe/SendGrid/analytics/CDNs) → blocked (`204`);
- reads (GET/HEAD), RSC navigation and HMR pass through untouched, so the workspace keeps working.

A small fixed "Safe sandbox" badge (with a blocked-count) marks the page. It is **dev-only**, restores the native `fetch`/XHR/`sendBeacon` on unmount, and changes **no production component, server action or permission** — it only intercepts the viewer's own browser while this page is open. This is defence-in-depth independent of auth: the request never reaches the server, so no DB write, email, notification, billing/Stripe op, invite, security/account change, integration change, file upload or external side effect can occur from a preview. Representations are still used for the heaviest mutators (Stripe, fetch-on-mount) as a second layer. **Residual note:** the guard is the safety net for *all* previews (including every future batch); individual components are not individually de-wired (that would require touching production code). A blocked server action may show a benign error/"couldn't save" state in a preview — that is cosmetic; the data is safe.

### 6.1b Sandbox hardening + isolated verification (2026-11-27, Ellis-requested rigor pass)

Ellis asked that browser interception **not** be treated as an absolute boundary, and that specific bypass vectors be verified. Done:

**Hardened** ([`SafePreviewGuard.tsx`](../../app/dev/components/_ds/SafePreviewGuard.tsx) + the extracted pure classifier [`sandbox-classify.ts`](../../app/dev/components/_ds/sandbox-classify.ts)):
- **Install moved to `useLayoutEffect`** (was a render-phase lazy initialiser) — removes the render-side-effect / discarded-render-leak risk the brief flagged; clean StrictMode mount→cleanup→remount (idempotent `__spSandbox` flag + window-stashed restore); restores native transports on unmount (incl. SPA nav away from `/dev/components`).
- **Native `<form>` submissions** — a document-level capture-phase `submit` listener cancels a form POST whose resolved `action` is cross-origin or a mutating `/api/**` (covers non-JS / navigation-based submits that never hit `fetch`).
- **WebSocket** — a constructor patch blocks cross-origin sockets (same-origin left alone so HMR works).
- fetch / XHR / sendBeacon patches retained.

**Isolated test** — the pure classifier was unit-tested in isolation (Node, no network, no real data): [`scratchpad/sandbox-test.ts`](../../), **20/20 pass**, covering server actions (block regardless of method/url), mutating same-origin `/api` POST/PUT/PATCH/DELETE (block), cross-origin incl. Stripe/SendGrid/postcodes/Carto (block), reads GET/HEAD/OPTIONS + RSC navigation (allow), and the two documented gaps (allow, as-documented).

**Audit of mounted-real previews:** none opens a WebSocket, uses native-form navigation, or mutates on mount (verified by grep across the mounted component dirs). So no live preview defeats the guard; where any surface could, it is catalogued as a representation instead.

**Honest limitations (documented, NOT claimed as absolute isolation):**
1. **Client safeguard, not a server authorization boundary.** The real protection against unauthorised mutation remains the server-side session/permission checks; this adds a hard client block so even an *authorised* viewer can't accidentally mutate from a preview.
2. **A native-fetch reference captured before install** (a module doing `const f = window.fetch` at eval time) would bypass the fetch patch. Direct `fetch(...)` calls resolve `window.fetch` at call time and ARE caught; no mounted preview captures an early reference.
3. **Cross-origin scripted iframes** have their own context and aren't patched. None mounted (EmailPreviewFrame is sandboxed WITHOUT allow-scripts → cannot fetch).
4. **Mutating GET requests** pass (reads allowed by REST convention). No mounted preview mutates on GET.
5. **On-mount reads** may fire before the layout-effect install — harmless status reads; user-triggered mutations are always post-install.

### 6.1 Verification + representation notes

- **Visual verification is Ellis-only.** I can confirm previews compile + render (route 200/307, `tsc` clean) but not that they look right. **All 66 new previews are pending your look** at `/dev/components` — the 11 Phase-0 primitives (selects / datetime / modals / drawers / tooltips / tabs / progress / text-inputs / identity) **and** the 55 Phase-1 entries.
- **Un-mountable surfaces** (coming phases): `FileShell`, `AgentShell`, server/DB-coupled pages need a session + `loadFilePageContext` → will be faithful **representations**, flagged, not literal components (the app-shell precedent).
- **Feature-gated / permission / pilot screens** (`messages` pilot, `focus` internal-only, `progressor-network` founder, business-settings flag, `migrate`/`clients` allowlists) — real state needs the gate on or fixtures; captured from source + flagged for your live verification.
- **The long tail** (214 inline buttons, 167 raw inputs) — accounted for by **count** here, not as 214 near-identical entries; genuinely distinct treatments get their own preview.
- **Competing primitives** (SegmentedSwitch vs arc segmented-control; PriceField vs PriceInput) tagged `conformance: unknown` — the canonical call is yours (Phase 5), not pre-empted.
- **Record drift (resolved):** REGISTRY.md / PROGRESS.md had lagged the live code; reconciled in Phase 0 (history preserved).
- **Phase 1 specifics:** (a) `GlassCard`'s shipped look is **DB-pick-driven** per card (Design Lab) — a preview can only show a `defaultVariant`, so the live surface is inherently a representation concern. (b) ~28 domain **modals/drawers** (Survey/Undo/Reconciliation/AddNode/SentEmail/ChainEmail…) need their originating flow or mock props to render true state — catalogued from source, flagged. (c) The **AgentDocumentUpload** modal uses hardcoded light hex (not tokens) so it isn't dark-aware — recorded as a deviation, not fixed. (d) The three biggest composites (`MilestoneRow` 1283 ln, `ActivityTimeline` 1527 ln, `ChainView` 1870 ln) are deep representation jobs — their constituents are enumerated in §4b; faithful full previews are a later batch.

---

## 7. Phase tracker

| Phase | Scope | Status |
|---|---|---|
| **0** | Reconcile records + conformance model + catalogue-gap primitives + this manifest | **✅ complete — approved 2026-11-27** |
| **1** | File-detail surface (shell + 11 tabs) | **✅ COMPLETE — 59 entries (+11 Phase 0). All 4 former blockers resolved (§6.0); GlassCard lens/cs-… documented. Every discovered implementation has a disposition. Awaiting Ellis's visual review (at the end of the app-wide exercise).** |
| **2** | Settings cluster (account 13 + business 12) | **✅ POPULATED — 61 entries across SET1–SET8 (chrome/primitives, profile/appearance, security/notifications, billing fork, team fork, business identity/chasing, portal/CRM, emails/templates/connections). Agency-vs-business duplication captured, not normalised (§9). Awaiting Ellis's visual review.** |
| **3** | Remaining agent pages | **✅ POPULATED — 30 entries (P3A–P3H) covering ~118 distinct implementations: All Files (views/filter/row/empty/preview), new-sale flow + constituents, migrate, chains workspace, completions, hub page + residual HubPreview, work-surface shells, focus, parked Messages, automated-emails cockpit, partners + solicitors, clients + agency detail, analytics (+ preview alternate), what's-new, progressor-network (audit-only snapshot §10). Page composites are faithful representations; pure leaves (empty states, active-filter banner, AgencyMeshMark) mount real. Awaiting Ellis's visual review.** |
| **Preview safety** | Hard sandbox isolation for `/dev/components` | **✅ DONE — SafePreviewGuard (§6.1a): blocks server actions / mutating API / external in the browser; dev-only; no production change.** |
| **4** | Auth/onboarding residuals | **✅ POPULATED — 6 entries (P4): password reset, invite acceptance (director + negotiator), move-invite, claim flow (real claim controls + SetupTwoFaForm mounted), registration/submission states. Preserves the signed-off auth approvals.** |
| **5** | Cross-cutting variation clusters — the comparison decisions | **✅ POPULATED — new `comparisons` area + 18 families (cards / heroes / buttons / icons / identity / counts / badges / inputs / type / tabs / modals / drawers / popovers / journeys / motion / density / borders / responsive). Each documents canonical-vs-competitors + status/conformance/sources/usage/differences/protected, with side-by-side renders (incl. an INTERACTIVE motion comparator — replay the real durations/easings). No winner chosen. §11.** |
| **6** | Patterns / Lifecycle / Governance areas | **✅ POPULATED — 7 entries (P6): destructive/confirmation, feedback/save-state, conventions, restricted-permissions, exceptional/errors, account-population lifecycle, first-login. Genuinely-empty governance (QA) categories documented as findings (§11), NOT filled with invented components.** |

---

## 8. Changelog

- **2026-11-27 — Phase 0.** Added `Conformance` axis (additive, distinct from `status`) + per-variant `status`/`conformance`; surfaced both in the EntryCard. Added 11 catalogue-gap entries (shared primitives, `not-reviewed`) with live previews. Added additive `identity` category. Created this manifest. Reconciled REGISTRY.md + PROGRESS.md (history preserved). No production files changed; existing 111 entries + approvals + signed-off flows untouched.
- **2026-11-27 — Phase 1 (first batch).** Exhaustively tree-walked the whole file-detail surface (shell + 11 tabs) via 3 discovery passes → **~100 distinct implementations** mapped into §4b with usages, mountability (M/R) and catalogued/outstanding. Catalogued **+6** entries (`not-reviewed`): AgentBanner (live, 5 kinds), GlassCard (live), the uploads family (document row + upload modal — fills the empty category), the 3 chat-bubble implementations (grouped), and the 5 journey/stepper renderers (grouped). `tsc` 0, `/dev/components` 200.
- **2026-11-27 — Phase 1 (batch 2).** Completed the partial journey entry (3→5: + ExchangeCelebration, ChainMiniMap); expanded GlassCard to all variants; +2 hero constituents (service pill, managing-agent). `tsc` 0.
- **2026-11-27 — Phase 1 (batches 3–4).** +12 entries: NextActionCard, checkpoint row (×3 states), FileSetupChecklist (real ProgressRing), MilestoneRow (×4 states), sale-health sidebar card, UndoMilestoneModal (launchable), AutoChaseCountdown (**live ticker**), reminder status pills, delivery ticks/dot, chase/activity event row, ManualTaskCard, ChainMapPanel row. **GlassCard corrected 29→30 variants** (v01 hidden baseline was missing). Reconciled metrics into 4 separate dimensions (A entries / B distinct impls / C variants+states / D usage). 27 distinct file-detail impls represented, 0 partial entries. `tsc` 0, `/dev/components` 200.
- **2026-11-27 — Phase 1 (batch 5).** +7 entries — the big composites: PropertyHero, hero status/track pill, file sidebar cards (×4: key-dates/agent/fees/quick-links), EnquiryTrackerPanel, ClientPortalPreview, chase stat tiles, EscalationPath. `tsc` 0.
- **2026-11-27 — Phase 1 (batch 6).** +6 entries — the launchable modal/drawer surface mounting the **real `ui/Modal` + `ui/Drawer` + `ui/Popover` shells**: milestone modals, file-status modals (Withdraw/Relist/ReviseExchange/SwitchService), file drawers (Reconciliation/AddNode/EmailConversation/Chase), SentEmailModal, SnoozeMenu, chase support modals (AutoChasePreview/AddFirm/AddClientEmail). Fixed a mid-array `const` mangling (TS1137) + a stray export. `tsc` 0.
- **2026-11-27 — Phase 1 (batch 7).** +11 entries — ActivityTimeline (filter bar/milestone card/comm card/NoteThread), ChainView (view-switch/cascade), StaffMessagesTab, legacy WhatsAppChat, AddManualTaskForm, ChainSidePanel, chase-thread constituents (StatCard/StateChip), setup relational rows (people/portal roster), special banners (reconcile/god-mode/view-as), bloom entrance, ExchangeCelebration (launchable). `tsc` 0.
- **2026-11-27 — Phase 1 (batch 8).** +6 entries — overview people & professional sections, overview sub-cards (×4), WhatsAppCloudPanel, PossiblePromisesPile, hero controls & file markers, panel skeletons (loading). `tsc` 0.
- **2026-11-27 — Phase 1 (batch 9, final).** +5 entries — chase inline controls (NextChaseControl/RescheduleChaseControl), activity composers (launchable), overview remaining sections, ExchangeDayControl (×3 states), ChainNodeSteps. Fixed a missing `Lock` phosphor import (TS2786). `tsc` **0**, `/dev/components` **200**.
- **2026-11-27 — Sandbox hardening + Phases 4/5/6 COMPLETE (app-wide population finished, +31).** (1) **Sandbox rigor pass** (§6.1b): moved install to `useLayoutEffect`, added native-form-submit + cross-origin-WebSocket blocks, extracted a pure classifier + a 20/20 isolated unit test, audited mounted previews (no WS / native-form / on-mount-mutation), documented 5 honest limitations (incl. "client safeguard, not a server authorization boundary"). (2) **Phase 4** (+6): auth/onboarding residuals — password reset, director + negotiator invite acceptance, move-invite, claim flow (real claim controls + SetupTwoFaForm preview mounted), registration/submission states. (3) **Phase 5** (+18): a new **`comparisons` area** grouping competing implementations into 18 visually-comparable families, each documenting canonical/competitors/status/conformance/sources/usage/differences/protected — with side-by-side renders and an **interactive motion comparator** (replay the real durations/easings). No winners chosen. (4) **Phase 6** (+7): real pattern/lifecycle entries (destructive, feedback, conventions, restricted, exceptional, account-lifecycle, first-login); empty QA-governance categories documented as findings (§11), not invented. Catalogue **272 → 303**. `tsc` **0 in my boundary** (7 whole-repo errors are all the other session's in-flight invoice + progressor-network work), `/dev/components` **200**. DS-only; nothing committed.
- **2026-11-27 — Preview-safety sandbox + Phase 3 COMPLETE (remaining agent pages, +30 across P3A–P3H).** (1) **Preview safety:** investigated the gallery's mutation surface (real server actions + mutating `/api` + uploads, unsafe for an authorised viewer despite session guards) and built a dev-only hard **SafePreviewGuard** (§6.1a) — blocks server actions / mutating API / external requests in the browser; no production change. (2) **LinkCard** reachability verified + reconciled (§6.0 note). (3) **Phase 3:** 3-agent discovery of the remaining agent surface (~118 distinct implementations) → **30 entries** (P3A All Files · P3B new-sale · P3C migrate/chains/completions · P3D hub+work-shells+focus+parked · P3E auto-emails cockpit · P3F partners/solicitors · P3G clients/agency-detail · P3H analytics/whats-new/progressor-network). Page composites are faithful representations (the session/DB/scope-coupled precedent); pure leaves mount real (AllFilesEmptyState, ActiveFilterBanner, AgencyMeshMark). Hub cards / reminders / enquiries / comms / auto-emails flows already had pre-audit entries — P3 catalogues the distinct page compositions + residuals (HubPreview, Focus, parked Messages, analytics-preview alternate). **Progressor-network audited read-only** — version snapshot recorded (§10); flagged for refresh; its file set NOT touched and its in-flight tsc error NOT fixed. Catalogue **242 → 272**. `tsc` **0 in my boundary** (sole whole-repo error is the other-session `progressor-network/page.tsx`), `/dev/components` **200**. DS-only; nothing committed.
- **2026-11-27 — Phase 2 COMPLETE (settings cluster, +61 across SET1–SET8).** Populated the account (`/agent/account/*`) + business (`/agent/settings/*`) settings surface after a 3-agent exhaustive discovery (§9). **61 entries**: SET1 chrome + shared primitives (12), SET2 profile/appearance (6), SET3 security/notifications (6), SET4 billing fork (8), SET5 team fork (7), SET6 business identity + chasing (6), SET7 client-portal + welcome-call + CRM (6), SET8 emails/templates/connections (10). The key discovery finding — **business re-imports most account components via props/variants** — was honoured: shared components are catalogued ONCE with a variant note; only **Billing** and **Team** (which genuinely fork into separate component trees) are catalogued as distinct agency-vs-business implementations, plus the business-only identity/invite components and account-only welcome-call/CRM. Duplication pairs captured, not normalised (AccountLeftNav vs BusinessSettingsNav, AutoInviteToggle vs BusinessInviteMode, EmailStudio vs EmailBrandingStudio, SenderDomainSection vs SendingAddressesSection, AppColourStudio vs BrandColorPicker/ThemePickerPlain, AgencyChaseGrid vs BusinessAutomationForm). Mount strategy: most forms mount the REAL component with fixture data (the toast context has a no-op default + useRouter is /dev-safe, so server actions only fire/guard on user action); Stripe, fetch-on-mount and async-server pieces are faithful representations (flagged). Catalogue **181 → 242**. `tsc` **0 in `_ds`** (the only whole-repo error is an unrelated in-progress other-session file, `app/agent/progressor-network/page.tsx`), `/dev/components` **200**. DS-only; nothing committed. Phase 2 fully populated — awaiting Ellis's visual review.
- **2026-11-27 — Phase 1 blocker resolution (batch FILE10, +4) + Phase 2 start.** Resolved all 4 former blockers per Ellis: **ChainGeoMap** → fixture representation (fictional pins/moves on the real `chain-map-shared` palette; zero tile/geocode/route calls; flagged in-preview); **DictationMic** → real component mounted for idle + recording with a no-op toggle + null analyser (no mic), plus unsupported/denied state notes (no "processing" state exists); **EmailPreviewFrame** → real component with fictional email HTML (sandbox `allow-same-origin`, no scripts, no data); **LinkCard** → catalogued as unreachable legacy (faithful representation + the `USE_COMPACT_TIMELINE=true` gate at `ChainDrawer.tsx:1215` documented; NOT deprecated/removed). **GlassCard `lens` + `cs-…`** accounted for as documented in-preview limitations (lens = LiquidLens optical material, not a class; cs-… = DB-injected rules absent in /dev). Catalogue **177 → 181**; Phase-1 entries **55 → 59**. `tsc` **0 in `_ds`** (whole-repo also 0 — an unrelated other-session `app/dev/progression-billing/BillingSuite.tsx` error appeared then was resolved by that session; never in my boundary), `/dev/components` **200**. DS-only; nothing committed. **Phase 2 (settings cluster) discovery launched** under the same methodology.
- **2026-11-27 — Phase 1 CLOSE + exact reconciliation.** Mechanically counted the catalogue: **177 entries** = 111 pre-audit + **66 new** (11 Phase 0 · **55 Phase 1**); all 28 batch arrays spread into `COMPONENTS`. Phase-1 entries fully enumerated in §5c. **B (distinct file-detail impls represented) ≈ 96 of ~102** — an enumerated rollup (A + the 11/55 split are the *exact* figures; B moves with grouped-entry slicing). **100% of the renderable file-detail surface is populated.** The remaining 4 — **ChainGeoMap (WebGL), DictationMic (mic permission), EmailPreviewFrame (live iframe), LinkCard (dead code)** — are genuine blockers needing Ellis's steer (§6.0). DS-only throughout (`app/dev/components/**` + `docs/design-system/**`); existing 111 entries/approvals/signed-off flows untouched; unrelated working-tree changes from the other session left alone; **nothing staged, committed, or pushed.** Phase 2 (settings) **not started** — awaiting approval.

---

## 9. Phase 2 — settings cluster coverage (2026-11-27)

**Scope:** the account settings surface (`app/(account)/` → `/agent/account/*`, 13 routes) + the business settings surface (`app/(business-settings)/` → `/agent/settings/*` + `/agent/team`, 12 routes). Discovery by 3 parallel read-only agents (account cluster, business cluster, shared-primitives + duplication).

**Distinct implementations discovered:** ~80 (account cluster ~68 mounted + 5 library-present-unmounted; business cluster 50; large overlap — most are the *same* components shared across both).

**The central finding (drives the de-dup):** `app/(business-settings)/*` does **not** have its own component set — it re-imports the same `components/account/**` components and differentiates only through **props/variants** (`AccountShell variant="business"`, `ProfileFormPlain roleLabel/hideRoleNote`, `ClientPortalSettings`/`PreviewPortalLink` swapping their save action, `BusinessSettingsNav` vs `AccountLeftNav`). So a shared component is catalogued **once** with a variant note, NOT twice. Only **Billing** and **Team** genuinely fork into separate component trees, and are catalogued as distinct agency-vs-business implementations.

**61 entries across 8 batches (all `not-reviewed`):**
| Batch | Area | Entries |
|---|---|---|
| SET1 | Chrome + shared primitives | 12 — AccountCard, AccountPageHeader, settings navs (dup pair), sidebar user, AccountDrawer, SectionMasterControl, RowActionsMenu, TeamMemberRow, SettingsNote, InlineAlert, SheetBandHeader, AccountShell (repr) |
| SET2 | Profile & appearance | 6 — ProfileFormPlain, EmailSignatureCard, WritingStyleCard, AccountDangerZonePlain, AppColourStudio, legacy appearance pair |
| SET3 | Security & notifications | 6 — ChangePassword, TwoFactor, Sessions, EmailNotifications, MobilePush, SilencedFiles |
| SET4 | **Billing fork** | 8 — MetricsStrip, BuildingInvoiceHero, InvoiceHistoryLines, PlanTermsCollapsed, PaymentBlockBanner (repr), agency PaymentMethod (repr), business plan (repr), business PaymentMethod + CancelPlanButton |
| SET5 | **Team fork** | 7 — AgencyNameForm, TeamListViewPlain, TeamManagementPlain (repr), JoinRequestsPlain, InviteDirectorPlain, MemberManageDrawer (repr), BusinessTeamView |
| SET6 | Business identity + chasing | 6 — BusinessIdentityForm, BusinessVatForm, BusinessBillingPointForm, AgencyChaseGrid, BusinessAutomationForm, AutomationSettingsForm |
| SET7 | Client portal + welcome + CRM | 6 — ClientPortalSettings (repr), invite controls (dup pair), AI explainer, portal links, AgencyWelcomeCallEditor, ConnectCrmPanel (repr) |
| SET8 | Emails + templates + connections | 10 — EmailsTabs, email editors (repr), EmailStudio pair (repr), sender-address pair (repr), EmailTemplatesManager (repr), TemplateRichEditor, ConnectionsMatrix (demo prop), connection cards (repr), provider logos, WeeklyBriefPreviewModal |

**Duplication pairs captured (NOT normalised):** AccountLeftNav vs BusinessSettingsNav · Billing agency-v2 set vs business set · Team agency set vs BusinessTeamView · AutoInviteToggle vs BusinessInviteMode · AgencyChaseGrid vs BusinessAutomationForm · EmailStudio vs EmailBrandingStudio · SenderDomainSection vs SendingAddressesSection · AppColourStudio/Live vs BrandColorPicker + ThemePickerPlain · ProfileFormPlain cluster (agency adds EmailSignatureCard; business omits). Each carries a `conformance` tag (`reimplementation` where it's a competing/forked implementation) + an in-entry note on how it diverges.

**Mount vs representation:** ~38 entries mount the REAL component with fixture data (safe because the AgentToaster context has a no-op default and `useRouter` is /dev-safe — server actions only fire/guard on user action); ~23 are faithful representations (flagged in-preview) for the Stripe surfaces (agency + business payment methods, card capture), fetch-on-mount surfaces (TeamManagementPlain, ConnectCrmPanel, the email editors/studios, sender wizard, templates manager, connection cards) and the async-server PaymentBlockBanner. Components with a built-in bypass were mounted via it: **ConnectionsMatrix** (`demo` prop, no fetch).

**Not in Phase 2 scope (unchanged):** the `MobilePushSection` lives under `components/agent/settings/` but is a settings section, catalogued here.

Phase 2 is **fully populated**. Awaiting Ellis's visual review (deferred to the end of the whole app-wide exercise per his instruction). **No genuine blocker arose** — every discovered implementation has a disposition (mounted, represented, or captured as a duplication variant).

---

## 10. Phase 3 — remaining agent pages coverage (2026-11-27)

**Scope:** every remaining in-scope agent / sales-progressor surface under `app/agent/**`, EXCLUDING the Phase-1 file-detail view (`/agent/transactions/[id]` + tabs) and the Phase-2 settings clusters. Discovery by 3 parallel read-only agents (transaction-lifecycle; work + comms; relationship/ops + gated).

**Distinct implementations discovered:** ~118 across lifecycle (~56), work/comms (~11 page-level + residuals), relationship/ops (~51).

**30 entries (P3A–P3H, all `not-reviewed`), covering ~118 implementations via grouped entries + variants + per-constituent source notes:**
| Batch | Area | Entries |
|---|---|---|
| P3A | All Files (`/agent/transactions`) | 5 — views (pipeline/list/forecast/map), filtering (stat-strip/filter-menu/active-banner[real]), row+signals, empty-state[real], floating preview |
| P3B | New sale (`/new`) | 6 — flow, memo hero+research, two-stage form, earnings/picker, guard/submit modals, drafts/demo |
| P3C | Migrate / Chains / Completions | 3 — migrate+history-grid, chains workspace, completions (workspace + grouped) |
| P3D | Hub residuals / work shells / focus / parked | 5 — hub page, HubPreview residual, work-surface shells, focus, parked Messages |
| P3E | Automated-emails cockpit | 1 — shell+panels + 5-tab + By-sale |
| P3F | Partners + Solicitors | 4 — directory, onboarding+popup+VAT, firm detail, partner settings |
| P3G | Clients + Agency detail | 3 — clients workspace, AgencyMeshMark[real], agency workspace |
| P3H | Analytics / What's New / Progressor Network | 3 — analytics(+preview alternate), what's-new, progressor-network(audit-only) |

**Mount vs representation:** most Phase-3 surfaces are page-level, session/DB/visibility-scoped server composites, so per the AppShell/FileShell precedent they are **faithful representations** (flagged, with source notes naming every real constituent). Pure leaves mount the REAL component: `AllFilesEmptyState`, `ActiveFilterBanner`, `AgencyMeshMark`. Every mounted real is click-safe via the SafePreviewGuard (§6.1a).

**Not re-catalogued (already covered):** the hub section cards (HUB pre-audit entries), reminders feed (REMINDERS), enquiries triage (ENQUIRIES), comms feed (COMMS), automated-email family rows + activity chart (AUTOEMAILS). P3D/P3E capture the distinct **page compositions** + residual/alternate surfaces (HubPreview, Focus, parked Messages, the By-sale/Outbox/Insights cockpit tabs) not covered by those component-level entries.

**Residual / alternate / parked surfaces captured (for comparison, no lifecycle decision):** `HubPreview` (abandoned kinetic hub), `AnalyticsPreviewPage` (distinct alternate analytics), `MessagesPage` (parked — `PARKED=true` → notFound).

**Route reconciliation (vs the inventory):** `/agent/all-files` does not exist (the All Files surface is `/agent/transactions`, metadata title "All Files"); `/agent/updates` does not exist (feed = `/agent/whats-new`; authoring = Command Centre, out of scope); `/agent/reminders*` does not exist (= `/agent/work-queue`); `/agent/solicitors` is a redirect into Partners; no standalone chain-detail route (per-row `ChainDrawer`); `focus-next` does not exist (only `/agent/focus`); "log an update" has no standalone page (file-detail composer + AgentFlagButton).

### 10.1 Progressor Network — audited version snapshot + refresh flag

The marketplace (`/agent/progressor-network`, founder-gated via `isFounderEmail`) is under **active concurrent development in a separate session**. Audited **read-only**; its files were **not modified** and its in-flight TypeScript error (`app/agent/progressor-network/page.tsx:34` — missing `relationships` + `handoverableSales`) was **not fixed** (it belongs to that session).

**Version audited (file set seen 2026-11-27):**
```
components/agent/progressor-network/
  AssignSaleModal.tsx · ConnectedProgressorCard.tsx · HowItWorksRail.tsx · NetworkConnectModal.tsx ·
  NetworkValueStrip.tsx · ProgressorCard.tsx · ProgressorNetwork.tsx · ProgressorProfileDrawer.tsx ·
  ProgressorStorefront.tsx · shared.ts · README.md
  connect-flow/ BusinessProfile.tsx · ConnectFlowRows.tsx · IncomingRequestCard.tsx ·
               PremiumBusinessCard.tsx · fixtures.ts · README.md
```
The P3H `p3-progressor-network` entry is an **audit-only representation** of this snapshot. **⚠ Requires a catalogue refresh once the concurrent marketplace work lands** — re-run discovery against the final file set and replace/expand the entry. (A prior commit `028d2f17` also added a `/dev` connect-flow preview for this surface; reconcile both on refresh.)

---

## 11. Phases 4–6 + FINAL application-wide reconciliation (2026-11-27)

### 11.1 Exact catalogue (mechanically counted)
**303 entries** = 111 pre-audit + 192 new. New by phase: **Phase 0** 11 · **Phase 1** 59 · **Phase 2** 61 · **Phase 3** 30 · **Phase 4** 6 · **Phase 5** 18 · **Phase 6** 7. (These are EXACT — `COMPONENTS.length` via array enumeration. Dimension **B**, distinct-implementations-represented, remains an *enumerated rollup* that is larger than the entry count because grouped entries + variants carry multiple implementations each; it is an estimate, not an exact figure, and is labelled as such throughout.)

### 11.2 Phase 4 — auth/onboarding (6 entries, P4)
`p4-password-reset` (forgot + reset forms), `p4-invite-acceptance` (director + negotiator, parallel impls), `p4-move-invite`, `p4-claim-flow` (ClaimLogo/HouseGlyph/CountUp/PasswordToggle/CtaButton mounted real + forms represented), `p4-setup-2fa` (SetupTwoFaForm via `preview`), `p4-registration-states` (role/account selection + submitting/success). Signed-off auth approvals (login/register/welcome/reset/invitations/claim-landing/terms/quote) preserved untouched.

### 11.3 Phase 5 — comparison families (18 entries, new `comparisons` area)
cards · heroes · buttons · icons · identity · counts · badges · inputs · type · tabs · modals · drawers · popovers · journeys · motion · density · borders · responsive. Each entry: canonical-vs-competitors documented in the summary, per-variant `conformance` (canonical / reimplementation / **unknown** for the genuine open decisions — PriceField vs PriceInput, SegmentedSwitch vs arc segmented) + `sources`, protected behaviours in `exceptions`, and side-by-side renders reusing the real components. The **motion** family is an interactive comparator (replay 140 / 240 / 520 / 180ms configs). **No winner chosen, nothing merged, nothing approved** — the families enable the decision, per the brief. Usage counts are carried in each summary from the §4 hotspots where known.

### 11.4 Phase 6 — patterns & lifecycle (7 entries, P6) + governance findings
Entries: `p6-destructive`, `p6-feedback`, `p6-conventions`, `p6-restricted`, `p6-exceptional`, `p6-account-lifecycle`, `p6-first-login` — each a real in-app pattern/lifecycle, referencing existing entries rather than re-rendering.

**Governance / QA categories — documented findings (NOT filled with invented components):**
- `accessibility`, `performance`, `regression`, `reuse`, `visual-qa`, `interaction-qa`, `responsive-qa` — these are **process/QA concerns, not component implementations**. They are governed by the Laws (Law 2 verify-before-done, Law 12 Definition of Done, Law 18 visual+behavioural regression) + CI, and have **no catalogue-able component**. Left empty by design (the workspace self-documents an empty category). This is the finding, not an omission.
- `decisions` → the running record is [DECISIONS.md](DECISIONS.md); `migration` → tracked here + in BUILD_PLAN; `deprecated` → the one unreachable-legacy implementation (LinkCard) is catalogued as `f1-link-card` under *cards* (deliberately NOT placed in the `deprecated` category, since Ellis directed it not be formally marked deprecated — lifecycle decision pending).

### 11.5 Final coverage sweep — every discovered implementation has a disposition
Against the in-scope route inventory (§3; agent + sales-progressor surface — Command Centre, buyer/seller/broker/solicitor portals and Boardwalk remain **out of scope** by the original brief):
| Disposition | Where |
|---|---|
| Already represented (pre-audit) | 111 entries (signed-off flows) |
| Newly catalogued | Phases 0–6 (192 entries) |
| Distinct variant within a grouped entry | throughout (e.g. 5 journeys, 30 GlassCard configs, 18 comparison families' competitors) |
| Represented within a comparison group | Phase 5 (18 families) |
| Unreachable / legacy | LinkCard (`f1-link-card`), HubPreview residual (`p3-hub-preview-residual`), parked Messages (`p3-messages-parked`), analytics-preview alternate (within `p3-analytics`) |
| Explicitly blocked / audit-only, with documented reason | Phase-1 blockers (all RESOLVED, §6.0) · GlassCard `lens`/`cs-…` (documented limitations, §6.0) · **Progressor Network** (audit-only snapshot + refresh requirement, §10.1 — see 11.6) |

**Mount vs representation vs visual-verified are tracked separately** (the dashboard §1). A source reference or written description is NOT counted as a visual preview — every entry has a render (live mount or faithful representation); none is description-only. **No partially-populated entries remain** (Phase-1 journeys 3→5 completed; GlassCard 29→30; no stubbed renders). Constituent-completeness: the big composites (file-detail, settings, lifecycle pages) had their constituents enumerated in §4b/§9/§10 and each has a preview or is a documented representation.

### 11.6 Progressor Network — refresh requirement retained
The concurrent marketplace work has **NOT stabilised** (its files still carry in-flight TypeScript errors in this working tree — `app/agent/progressor-network/page.tsx`, `lib/command/email-catalogue/`, `lib/progression/client-invoice-send.ts`, all the other session's). Therefore the audit-only snapshot (§10.1) and its **explicit refresh requirement are retained**; its files were not touched and its errors not fixed. Refresh when that session lands.

### 11.7 Review readiness
The library now supports the comprehensive visual review + canonicalisation exercise: any implementation is **findable** (nav areas + search + the `comparisons` area), its **usage** is noted (summaries/§4), its **appearance + behaviour** are inspectable (live mounts + launchable modals/drawers + the interactive motion comparator; the SafePreviewGuard makes every control click-safe), competing implementations are **side-by-side** (Phase 5), and each carries its **conformance + review status** (all new = `not-reviewed`; existing approvals preserved). **No consolidation performed.** Whole-repo `tsc` shows only the other session's in-flight errors; my boundary is clean; `/dev/components` renders 200.

---

## 12. Interaction-audit approved patterns catalogued (2026-11-27, `IA_ENTRIES`)

The interaction/UX audit (`/dev/interaction-audit`, report `docs/audits/INTERACTION_UX_AUDIT.md`) produced 14 recommendations; Ellis **approved 12** and declined 2 (focus-staging, checkbox-tick — he's happy with the current). At his request the 12 approved patterns are now catalogued in the library **like everything else** — 12 `IA_ENTRIES` in `components.tsx`, each:
- **`not-reviewed`** (consistent with the convention; the audit approval is recorded in each entry's `exceptions` note "Approved in the interaction audit (2026-11-27)"), `conformance: canonical`.
- **Byte-for-byte source traceability** in `sources`: both where the CURRENT behaviour lives (the real component / token / keyframe) AND the APPROVED implementation (`app/dev/interaction-audit/_audit/motion-kit.tsx`).
- A **live preview that mounts the real approved primitive** (SuccessButton, Pressable, MorphIcon, Collapse, the motion scale, the reduced-motion gate) so it can't drift.

The 12: `ia-success-button`, `ia-pressable`, `ia-icon-morph-chevron`, `ia-icon-morph-copy`, `ia-icon-morph-password`, `ia-collapse`, `ia-row-exit`, `ia-optimistic-toggle`, `ia-hit-area` (set to Ellis's refinement — the canonical `agent-icon-btn` invisible-circle-reveals-faded-circle-on-hover), `ia-frequency`, `ia-motion-scale`, `ia-reduced-motion`. Placed in their natural categories (buttons / navigation / text-inputs / cards / rows / toggles / motion). **These remain adaptations of existing canonical pieces + a few tiny new primitives built from them — no new dependency, no production change, nothing committed.** Catalogue total **303 → 315**.
