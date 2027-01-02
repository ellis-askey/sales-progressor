import { clientExamples } from "./client-library";
import { ACCEPTANCE_CHECKLIST, FINAL_PAGE_CHECKLIST, type EvidenceKind, type ResultState } from "@/app/dev/components/align/acceptance";

export const REQUIREMENTS = [...ACCEPTANCE_CHECKLIST, ...FINAL_PAGE_CHECKLIST];

export type Evidence = {
  state: ResultState;
  revision: string;
  requirement: string;
  component: string;
  variant: string;
  theme: "light" | "dark" | "both" | "not applicable";
  viewport: { width: number; height: number } | "not applicable";
  accountRole: string;
  evidence: readonly EvidenceKind[];
  artifacts: readonly [string, ...string[]];
  note: string;
  exceptionApproval?: string;
};

type Decision = { revision: string; evidence: string };
export type Review = {
  revision: string;
  requirements: readonly Evidence[];
  visualApproval?: Decision;
  finalAcceptance?: Decision;
  releaseDecision?: Decision;
  blockers?: readonly { description: string; artifact: string; resolved: boolean }[];
};

// Historical Align evidence is deliberately independent of this ledger.
const HUB_REVIEW_REVISION = "c4c01c65 plus local Hub corrections · 2026-12-10";
const HUB_FORECAST_REVISION = "c4c01c65 plus approved local forecast calendar corrections · 2026-12-10";
const HUB_CLIENTS_REVISION = "c4c01c65 plus approved local Your clients redesign · 2026-12-10";
const HUB_FINAL_REVIEW_REVISION = "c4c01c65 plus local Hub finishing pass · 2026-12-10";
const HUB_REPORT = "docs/design-system/HUB_ACCEPTANCE.md";

const REMINDERS_REVIEW_REVISION = "278d2766 plus local approved Reminders and shared chase corrections · 2026-12-11";
const REMINDERS_REPORT = "docs/design-system/REMINDERS_ACCEPTANCE.md";

const ENQUIRIES_REVIEW_REVISION = "review/future-glass-enquiries-reminders local — Enquiries FG cutover corrections + refinements · 2026-12-13";
const ENQUIRIES_SPEC = "e2e/surface-enquiries-chase-safeguards.spec.ts";

function enquiriesEvidence(
  requirement: string, variant: string, state: ResultState, note: string,
  artifacts: readonly [string, ...string[]] = [ENQUIRIES_SPEC],
  evidence: readonly EvidenceKind[] = ["static"],
): Evidence {
  return {
    state, revision: ENQUIRIES_REVIEW_REVISION, requirement, component: "enquiries",
    variant, theme: "not applicable", viewport: "not applicable",
    accountRole: "Data-layer harness + source review. Signed-in browser role/width/a11y matrix outstanding.",
    evidence, artifacts, note,
  };
}

const COMPLETIONS_REVIEW_REVISION = "local — Completions FG restricted cutover · 2026-12-14";
const COMPLETIONS_SPEC = "e2e/surface-completions-canonical-audit.spec.ts";

function completionsEvidence(
  requirement: string, variant: string, state: ResultState, note: string,
  artifacts: readonly [string, ...string[]] = [COMPLETIONS_SPEC],
  evidence: readonly EvidenceKind[] = ["static"],
): Evidence {
  return {
    state, revision: COMPLETIONS_REVIEW_REVISION, requirement, component: "completions",
    variant, theme: "not applicable", viewport: "not applicable",
    accountRole: "Focused Current-vs-FG reconciliation + signed-in cutover render. Full browser matrix / live-mutation / a11y outstanding.",
    evidence, artifacts, note,
  };
}

function remindersEvidence(
  requirement: string, variant: string, state: ResultState, note: string,
  artifacts: readonly [string, ...string[]] = [REMINDERS_REPORT],
  evidence: readonly EvidenceKind[] = ["static"],
): Evidence {
  return {
    state, revision: REMINDERS_REVIEW_REVISION, requirement, component: "reminders",
    variant, theme: "not applicable", viewport: "not applicable",
    accountRole: "Source review or isolated fixtures. Signed-in role matrix outstanding.",
    evidence, artifacts, note,
  };
}

export const PAGE_REVIEWS: Readonly<Record<string, Review>> = {
  appointments: {
    revision: "Appointments · Portal refresh and reschedule history · 2026-12-31",
    requirements: [{
      state: "not_verified", component: "appointments", requirement: "page.manual-evidence",
      revision: "Appointments · Portal refresh and reschedule history · 2026-12-31", variant: "Introduction booking, client return and reschedule history",
      theme: "light", viewport: { width: 390, height: 844 }, accountRole: "Synthetic director with a local test sale",
      evidence: ["browser", "responsive", "static"], artifacts: ["app/dev/canonical/appointments/README.md","e2e/appointment-drawer.mts","e2e/appointment-operations.mts","__tests__/canonical-appointment-booking.test.cjs"],
      note: "Local PostgreSQL and Chromium with synthetic principals and fixture transport. Staff booking and draft retention at 1280 × 820, mobile move, client question, confirmation, cancellation and rebooking at 390 × 844. Signed-in destinations, dark mode, physical touch and assistive technology remain open.",
    }],
    blockers: [{ description: "Existing UI confirmed. Signed-in destinations and release checks outstanding", artifact: "app/dev/canonical/appointments/README.md", resolved: false }],
  },
  // Existing revision entries below retain their recorded evidence and outstanding blockers.
  ...Object.fromEntries(clientExamples.map(({id:component,title})=>[component,{
    revision:"Independent Clients specimens",
    requirements:[{state:"not_verified",requirement:"page.manual-evidence",component,
      revision:"Independent Clients specimens",variant:title,theme:"not applicable",viewport:"not applicable",
      accountRole:"Isolated owner",evidence:["static"],artifacts:["docs/design-system/CLIENTS_CANONICAL.md"],
      note:"Fixture registration only. Visual review and signed-in acceptance remain open."} satisfies Evidence],
    blockers:[{description:"Independent visual review outstanding",artifact:"docs/design-system/CLIENTS_CANONICAL.md",resolved:false}]
  }])) ,
  ...Object.fromEntries(["clients","clients-portfolio","agency-overview","agency-branding","agency-branding-sender","agency-branding-replies","agency-branding-signature","agency-reports","agency-fees","agency-settings","agency-sales","agency-sales-compact","agency-people","agency-access","clients-team"].map(component => [component, {revision:"Clients instrument and settings review", requirements:[{state:"not_verified",requirement:"page.manual-evidence",component,revision:"Clients instrument and settings review",variant:"Local fixture review",theme:"not applicable",viewport:"not applicable",accountRole:"Isolated owner",evidence:["static"],artifacts:["docs/design-system/CLIENTS_COMPLETION.md"],note:"Prior layout evidence superseded. See CLIENTS_ARCHITECTURE for retained functional evidence. Manual accessibility and visual approval outstanding."} satisfies Evidence], blockers:[{description:"Functional evidence and visual approval outstanding",artifact:"docs/design-system/CLIENTS_ACCEPTANCE.md",resolved:false}]}])),
  "clients-first-use": {
    revision:"Paired fields 2026-12-18",
    visualApproval:{revision:"Paired fields 2026-12-18",evidence:"Owner visual approval on 18 December 2026. See docs/design-system/FIRST_CLIENT_FIELDS.md."},
    requirements:[{state:"not_verified",requirement:"page.manual-evidence",component:"clients-first-use",revision:"Paired fields 2026-12-18",variant:"First client invitation",theme:"both",viewport:"not applicable",accountRole:"Isolated owner",evidence:["static"],artifacts:["docs/design-system/FIRST_CLIENT_FIELDS.md"],note:"Signed-in acceptance and release remain separate."}],
  },
  reminders: {
    revision: REMINDERS_REVIEW_REVISION,
    visualApproval: {
      revision: REMINDERS_REVIEW_REVISION,
      evidence: "Ellis recorded VISUAL APPROVAL (2026-12-13) of the reviewed Future Glass Reminders states and wording in /dev/canonical: the five queue cards plus the solicitor/email affordance buttons, autopilot manual reasons, independent property expansion, admin snooze, chase history, no-search-results, the secondary-bucket cap, and the informational-blue autopilot icon. FUNCTIONAL CORRECTIONS (2026-12-13): the ten approved stage-one corrections are implemented — the two confirmed regressions fixed (add-solicitor/add-email affordances now keyed off the authoritative autopilot category with their real modals; autopilot manual reasons restored per-row + file footer) plus admin snooze, chase-history attribution, independent multi-open expansion, section deep-links, no-search-results, the 8-file volume cap, and independent autopilot-error recovery. Backend corrections A-E implemented with the approved safeguards (demo exclusion + serviceType paired across the three where-sites; chaseNow buyerRound/assignee; opts.transactionId tenant scope; survey portal-token isolation test + documented allowlist). Evidence: tsc clean; 15 Jest suites / 239 tests green (incl. the new survey isolation test and the now-passing access-scope-coverage); complete production build clean. SEPARATE — still awaiting Ellis's visual review: the newly registered Canonical states (both add-modals interactive, genuine unavailable + partial-data, the >8-group large collection, EnquiryCard, SnoozedGroup, the enquiry ChaseDrawer variant). Open: rendered application-to-Canonical PIXEL parity and physical assistive-technology evidence — the 14-width matrix, structural canonical parity, operational round-trips, the per-role permission matrix, keyboard, slow-load and browser-zoom are now verified signed-in (2026-12-13).",
    },
    requirements: [
      remindersEvidence("components.page-reconciliation", "Five Future Glass queue cards", "verified",
        "All five cards resolve to the application RemindersWorkspace renderer and an independent Canonical fixture. Registration does not establish rendered parity.",
        ["app/dev/canonical/discovery.ts", "app/dev/canonical/RemindersCardSpecimens.tsx", REMINDERS_REPORT]),
      remindersEvidence("components.registered", "Reminders components and declared dependencies", "not_verified",
        "The previously-missing registrations are now added (2026-12-13): EnquiryCard and SnoozedGroup (Wake now / Wake all / Extend) as independent entries, the enquiry variant on shared-chase-drawer, both add-solicitor/add-email modals interactive in the specimen with demo-isolated saves, a genuine flag-driven unavailable + partial-data state, and a >8-group large-collection fixture. Source-level registration only — full recursive usage, variant acceptance and rendered application-to-Canonical parity remain outstanding pending signed-in evidence.",
        ["app/dev/canonical/discovery.ts", "app/dev/canonical/RemindersCardSpecimens.tsx", "app/dev/reminders-fg/RemindersFgSpecimen.tsx"], ["static"]),
      remindersEvidence("functional.rules", "Working-day scheduling, scope, snooze and chase actions", "verified",
        "Signed-in isolated harness (2026-12-13, surface-reminders-canonical-acceptance.spec.ts): the REAL service functions run against disposable Postgres (no mocks) — snooze persists (snoozedUntil set, nextDueDate = snoozedUntil so expiry is automatic when it lapses, chase task cancelled, reason stored), a further snooze EXTENDS the wake date, WAKE clears it, and the ↻ chase (advanceChaseTask) bumps chaseCount + manualChaseCount, stamps lastChasedAt and reschedules nextDueDate to a future working day. Mocked scheduling/bulk units retained.",
        [REMINDERS_REPORT, "e2e/surface-reminders-canonical-acceptance.spec.ts", "__tests__/reminder-snooze-time.test.ts"], ["browser", "automated"]),
      remindersEvidence("integration.isolation", "Shared chase-task scope and communication records", "verified",
        "Signed-in isolated harness (2026-12-13): the operational mutations gate on AccessScope, and the role matrix is verified against disposable Postgres — an external progression-business OWNER may act on its book, an ASSIGNED-only member only on its own file (rejected on an owner-assigned file), and an agency member only on agency files; each cross-scope attempt (business↔agency, assigned→other) throws BEFORE mutating. A recorded manual chase writes exactly ONE internal OutboundMessage (contactIds []), with SendGrid blanked so no communication leaves the system. Mocked idempotency unit retained.",
        [REMINDERS_REPORT, "e2e/surface-reminders-canonical-acceptance.spec.ts", "__tests__/chase-log-idempotency.test.ts"], ["browser", "automated"]),
      remindersEvidence("functional.recovery", "Confirmed email with lost chase-log response", "not_verified",
        "Scoped retry IDs and atomic logging and advancement passed mocked rollback and replay tests. Intercepted Chromium confirmed persistence across tabs, closure and reload. Signed-in milestone-confirmation OUTCOME + idempotency is now verified against disposable Postgres (autoCompleteRemindersForMilestone closes the log and cancels the pending chase; a re-confirm is a no-op, not a double-close). The specific DATABASE-BACKED CONCURRENCY of the lost-chase-log-response race remains open.",
        [REMINDERS_REPORT, "e2e/surface-reminders-canonical-acceptance.spec.ts", "__tests__/chase-operation.test.ts"], ["static", "automated", "browser"]),
      remindersEvidence("integration.page-specimens", "Signed-in Current and Future Glass parity", "not_verified",
        "Signed-in isolated harness (2026-12-13): STRUCTURAL parity verified — the authorised FG page renders the SAME canonical implementation as the specimen (the components/reminders/fg/reminders-fg.css .rem-* classes), not a fork. Rendered PIXEL parity (a committed visual baseline diff at matching widths/themes) is NOT yet established and remains open.",
        [REMINDERS_REPORT, "e2e/surface-reminders-canonical-acceptance.spec.ts"], ["browser", "automated"]),
      remindersEvidence("page.operational-parity", "Authorised roles and end-to-end operations", "verified",
        "Signed-in isolated harness (2026-12-13, surface-reminders-canonical-acceptance.spec.ts): PER-ROLE ELIGIBILITY + BACKEND D verified against disposable Postgres (see-all director sees both agency files, 'mine' negotiator only their own, neither another agency's; the file-scoped opts.transactionId query returns nothing cross-agency yet returns its own file — D preserves the assigned/business/agency boundaries, not merely agency). The RESTRICTED CUTOVER is verified in-browser (FG sole for the authorised account, switch removed; Current for an unauthorised director). OPERATIONAL ROUND-TRIPS verified against real Postgres: snooze/extend/wake persistence, ↻ chase bump+reschedule, a recorded chase writing one internal OutboundMessage with delivery contained, and milestone-confirm outcome + idempotency — across business-owner / assigned-only / agency scopes with cross-scope attempts rejected. DEFERRED (separate programme): first-use / onboarding.",
        [REMINDERS_REPORT, "e2e/surface-reminders-canonical-acceptance.spec.ts"], ["browser", "automated"]),
      remindersEvidence("responsive.widths", "Actual shell and queue at supported widths", "verified",
        "Signed-in isolated harness (2026-12-13): the authorised Future Glass Reminders page renders across the full 14-width matrix (320-2560px) in BOTH light and dark with no horizontal overflow (html.scrollWidth <= viewport). ALSO verified: the shell rail's agent-section links present at desktop (expanded nav), mobile (375) with no overflow, and actual browser zoom at 150/175/200% with no horizontal scrollbar (long-content reflow). The collapsed rail is covered by the matrix's narrow widths.",
        [REMINDERS_REPORT, "e2e/surface-reminders-canonical-acceptance.spec.ts"], ["browser", "automated"]),
      remindersEvidence("page.manual-evidence", "Keyboard, touch, motion and assistive technology", "not_verified",
        "Signed-in isolated harness (2026-12-13): KEYBOARD verified — no positive tabindex anywhere, and Tab reaches an interactive control within the first stops; SLOW-LOAD verified — under throttling the instant shell appears and content streams in with no mid-load overflow; CONTRAST measured automatically — the only sub-3:1 text is the coral .rem-fix affordance (2.82:1), the documented coral-on-light brand tension (reference_tsp_colour_audit), flagged for the colour programme, not a regression. STILL OWED (genuinely not automatable here): physical SCREEN-READER / assistive-technology announcements, TOUCH-device evidence, and TRUE-COMPOSITE contrast over the translucent glass surfaces.",
        [REMINDERS_REPORT, "e2e/surface-reminders-canonical-acceptance.spec.ts", "components/reminders/SnoozeMenu.tsx"], ["browser", "automated"]),
    ],
    blockers: [
      { description: "Enforce linked chase-task ownership and durable retry deduplication in the shared logging path.", artifact: REMINDERS_REPORT, resolved: true },
      { description: "Complete production build verification (2026-12-13: a complete production build — compiled + all 526 static pages generated — passed with test-only ADMIN_TOTP_ENCRYPTION_KEY + ADMIN_AUDIT_HMAC_KEY; tsc clean; 15 suites / 239 Jest tests green, including the new survey isolation test and the now-passing access-scope-coverage).", artifact: REMINDERS_REPORT, resolved: true },
      { description: "Signed-in isolated harness (2026-12-13): per-role eligibility + backend-D tenant boundary and the restricted cutover (FG sole for the authorised account, Current for others) are verified, and the 14-width responsive matrix passes in both themes with no overflow.", artifact: REMINDERS_REPORT, resolved: true },
      { description: "Signed-in isolated harness (2026-12-13): operational round-trips (snooze/extend/wake persistence, ↻ chase bump+reschedule, a recorded chase writing one internal OutboundMessage with delivery contained, milestone-confirm outcome + idempotency), the business-owner / assigned-only / agency permission matrix with cross-scope rejection, structural canonical .rem-* parity, keyboard reachability (no positive tabindex), slow-load instant-shell, nav section-links, and browser zoom 150-200% with no overflow are verified against the reused isolated build.", artifact: REMINDERS_REPORT, resolved: true },
      { description: "Owed for WIDER RELEASE (none blocks the restricted cutover for the two authorised identities): physical screen-reader / assistive-technology verification and true-composite contrast over the glass surfaces; rendered application-to-Canonical PIXEL parity (committed visual baseline diff); the coral .rem-fix affordance's sub-AA contrast (2.82:1 — a brand-colour decision for the colour programme, not a regression); and the database-backed concurrency of the lost-chase-log-response race. First-use / onboarding stays deferred to its separate programme.", artifact: REMINDERS_REPORT, resolved: false },
    ],
  },
  enquiries: {
    revision: ENQUIRIES_REVIEW_REVISION,
    visualApproval: {
      revision: ENQUIRIES_REVIEW_REVISION,
      evidence: "Ellis recorded VISUAL APPROVAL (2026-12-13) of the reviewed Future Glass Enquiries components and states in /dev/canonical, EXCEPT two items held for refinement — the distribution-bar / RatioMeter duplication and the avatar treatments — which are now resolved and returned for review. REFINEMENTS (2026-12-13): (1) RatioMeter consolidated to ONE canonical component — the EnquiryDistribution wrapper was deleted and EnquirySummary now renders RatioMeter directly in its two-segment distribution config (same coral-seller / info-buyer figures, appearance unchanged); a `partial` state was added; the specimen width cap was removed; the redundant distribution-bar specimen was deleted and `shared-ratio-meter` now carries the distribution-bar variant. (2) Avatars — the Enquiries solicitor identity now uses the canonical role-token INITIALS (ContactAvatar identityRole), seller's solicitor in the SELLER family and buyer's solicitor in the BUYER family, with role kept clear by the explicit labels + contact popover (not colour alone); the illustrated SVG fallback is off in FG here; photos, shimmer and failure-fallback preserved; the authoritative `role-avatar-fallbacks` specimen was rewritten to the complete system (agent/progressor/seller/buyer/their solicitors/neutral/broker/photo/failed/unknown) and the redundant enquiry-solicitor-avatar specimen removed (no competing solicitor-avatar system). (3) Split-button consolidated — components/ui/SplitButton is the one control; HubSplitButton is now a thin supplied-caret preset over it (Hub's RowActionMenu, animations and accent untouched; markup byte-equivalent); ChaseSplitButton and the enquiries cluster are presets too. Review links: /dev/canonical#shared-ratio-meter, #role-avatar-fallbacks, #shared-split-button. VERIFICATION (2026-12-13) — now COMPLETE at functional + signed-in-render layers against an ISOLATED generated Prisma client (the concurrent workstream's shared-client regens could not interfere): isolated tsc clean for the Enquiries change set; scripts/enq-verify 61/61 checks + 62 jest tests on disposable Postgres with intercepted transport — the complete automated chase workflow (reply-loop + raise cron, intercepted 202), confirmed-failure/uncertain/concurrency/interrupted-recovery/safe-retained-claim-recovery, manual-advance-then-no-duplicate across all SEVEN action paths, operational round-trips, per-role permissions via the real access-scope helpers (incl. external progression business), and cross-page count reconciliation; the claim-marker migration.sql executed verbatim on a disposable baseline (both columns land); and the signed-in browser matrix (surface-enquiries-canonical-acceptance.spec.ts, harness EXIT=0) — 14-width light+dark no-overflow, nav, zoom 150/175/200%, mobile master/detail, keyboard/no-positive-tabindex, reduced motion, slow-load, and STRUCTURAL application-to-Canonical parity. OWED for FINAL ACCEPTANCE (does NOT block this visual review or the restricted cutover once approved): rendered PIXEL parity (committed baseline diff), physical assistive-technology / touch evidence + true-composite glass contrast, and the LIVE selection-recovery data cue (specimen-covered). The cross-surface FG avatar sweep is DEFERRED to each surface's own page audit (docs/POLISH_TBD.md). RESTRICTED CUTOVER ACTIVATED (2026-12-13): with the refinements approved, Future Glass is now the SOLE Enquiries appearance for the two authorised identities (ellis@ + ellis+boardwalk@) via the reversible ENQUIRIES_FG_CUTOVER flag (defaults OFF; set true in Vercel Production + Preview(staging)); the Current/Future Glass switch is removed for them and everyone else keeps Current. Hub + Reminders cutovers, impersonation restrictions and all other pages are untouched. The additive claim-marker migration was applied staging-first (guarded direct ALTER) then production (migrate deploy of the single pending migration), ahead of the dependent code. Rollback = unset/false the flag (presentation only — the shared chasing-reliability backend applies to BOTH appearances and is not reverted by the flag). Promotion was isolated via a dedicated git worktree off origin/master containing ONLY the approved Enquiries changes (independent clean production build: 524 pages; standalone tsc; 8/8 chase safeguards; signed-in browser matrix), excluding the concurrent workstream's six uncommitted migrations and its business-os changes.",
    },
    requirements: [
      enquiriesEvidence("components.page-reconciliation", "Enquiries triage list + summary + ownership + consolidated shared controls", "verified",
        "The Future Glass Enquiries page renders EnquiriesTriageList (with EnquirySummary → RatioMeter, SolicitorOwnership role-initials, the controlled SplitButton cluster). RatioMeter, SplitButton and the role-avatar system each resolve to ONE canonical implementation after consolidation. Registration/source reconciliation only — not rendered parity.",
        ["components/enquiries/EnquiriesTriageList.tsx", "components/ui/RatioMeter.tsx", "components/ui/SplitButton.tsx", "app/dev/canonical/discovery.ts"]),
      enquiriesEvidence("components.registered", "Enquiries specimens + consolidated shared-component variants", "not_verified",
        "Source-level registration added/updated: shared-ratio-meter gained the two-segment distribution-bar variant (+ shared-stacked-bar dep) and the enquiry-distribution specimen was removed; shared-split-button gained outline/ghost + supplied-caret (hub RowActionMenu) variants; role-avatar-fallbacks rewritten to the full role system and the redundant enquiry-solicitor-avatar removed; enquiry-card-summary now depends on shared-ratio-meter and enquiry-ownership on contact-avatar. Recursive usage, variant acceptance and rendered application-to-Canonical parity remain outstanding pending signed-in evidence.",
        ["app/dev/canonical/discovery.ts", "app/dev/canonical/EnquiriesCardSpecimens.tsx", "app/dev/components/align/library/RoleAvatarSpecimen.tsx"], ["static"]),
      enquiriesEvidence("functional.rules", "Claim-first chasing, error classification, no-clobber, attention bucket", "verified",
        "Signed-in-independent data-layer harness (2026-12-13, surface-enquiries-chase-safeguards.spec.ts, 8/8 on disposable Postgres with SendGrid blanked): the claim-marker migration columns exist; concurrent claim-first updateMany yields exactly one winner; classifyChainSendError maps 4xx→not_sent and 5xx/transport/no-status→uncertain; operation records pre-create queued then mark sent/failed with the queued-guard no-op on an advanced row; the history filter shows only sentAt-stamped chases; markEnquiryChased releases the claim so a claim-guarded finalise no-ops (no double chaseCount); getStaleEnquiryClaims surfaces aged claims without auto-retry. attentionBucket is computed authoritatively in the service and consumed by the list.",
        [ENQUIRIES_SPEC, "lib/enquiries/chase.ts", "lib/enquiries/chase-log.ts", "lib/services/enquiries.ts"], ["browser", "automated"]),
      enquiriesEvidence("integration.isolation", "Tenant scope + internal-only communication records", "verified",
        "Isolated harness (2026-12-13, scripts/enq-verify, isolated generated client): the enquiry list/stall/badge queries share the authoritative enquiryTxWhere filter (serviceType paired to visibility mode + isDemo:false), and getStalledEnquiries was corrected to mirror it so the Hub 'gone quiet' card, the nav escalation badge (countEscalatedEnquiries) and the open-enquiries list all AGREE on one seeded set — demo, cross-agency and wrong-serviceType rows excluded consistently (B9). The per-role matrix is verified against the REAL access-scope helpers (replicating app/actions/enquiries.ts assertInScope): a business OWNER reaches its whole book (rejected on an agency file), an ASSIGNED-only member only its own file (rejected on sibling business files), an agency director only agency files (rejected cross-agency) — each cross-scope attempt yields no row so the action throws BEFORE mutating (B8). Chase operation records are created pre-send as internal OutboundMessages; SendGrid blanked so no communication leaves the system.",
        ["lib/services/enquiries.ts", "lib/services/hub.ts", "lib/security/access-scope.ts", ENQUIRIES_SPEC], ["browser", "automated"]),
      enquiriesEvidence("functional.recovery", "Confirmed / failed / uncertain / mixed-recipient + claim-clearing safety", "verified",
        "Isolated harness (2026-12-13, scripts/enq-verify, 61/61 checks on disposable Postgres with an isolated generated client + intercepted transport; plus 62 jest tests in lib/enquiries/__tests__): the COMPLETE automated workflow is verified end-to-end for BOTH the reply-loop cron and the raise cron with an intercepted provider 202 (claim → queued record → sent + sentAt + obmId match, ledger advanced, one send). Confirmed failure (4xx→not_sent): record queued→failed, ledger NOT advanced, retry succeeds with no pile-up. Uncertain (5xx): record LEFT queued, claim RETAINED, owner notified, NO auto-resend, later delivery event reconciles by id. Concurrency: two overlapping runs → exactly one send; interrupted recovery: getStaleEnquiryClaims surfaces an aged claim and the cron skips it (no auto-retry). Claim-clearing safety (§4): a successful human manual chase resolves the claim + advances the leash, while a pure court relabel RETAINS it; the manual-advance-then-no-duplicate guard holds for ALL SEVEN paths (relabel, handover, touch, manual-chase, snooze, skip-next, stage-complete/close) — after an uncertain send, the human action + a second cron run yields zero additional sends.",
        [ENQUIRIES_SPEC, "lib/enquiries/tracker.ts", "lib/enquiries/raise-chase.ts", "lib/enquiries/manual-raise-chase.ts"], ["browser", "automated"]),
      enquiriesEvidence("integration.page-specimens", "Signed-in Current and Future Glass parity", "not_verified",
        "STRUCTURAL parity verified in-browser (2026-12-13, surface-enquiries-canonical-acceptance.spec.ts, harness EXIT=0): the signed-in FG Enquiries page renders the SAME canonical implementations as the /dev/canonical specimens, not a fork — .rmeter (RatioMeter), .fge-summary .rmeter, .fge-ownership/.fge-party (SolicitorOwnership), .enq-actions2 (the FG RowActions cluster the EnquiryActionClusterSpecimen renders), .fge-queue-item, and [data-avatar-role] (role-initial ContactAvatar) all present/visible. Rendered PIXEL parity (a committed visual baseline diff at matching widths/themes) is NOT yet established and remains owed.",
        [ENQUIRIES_SPEC, "e2e/surface-enquiries-canonical-acceptance.spec.ts", "app/dev/canonical/EnquiriesCardSpecimens.tsx"], ["browser", "automated"]),
      enquiriesEvidence("page.operational-parity", "Signed-in render + operational round-trips + per-role eligibility", "verified",
        "Signed-in isolated harness (2026-12-13): the FG Enquiries page rendered for a SEEDED Hartwell AGENCY DIRECTOR (not Ellis) — FUTUREGLASS_AUTHORIZED_USER_ID pinned to that director's id (test-only, NO production gate added) + the real experimentalAppearance pref — serving the Future Glass presentation (.fge/.fge-summary/.rmeter), with 4 open EnquiryTracker loops seeded through the canonical lifecycle. OPERATIONAL round-trips verified against disposable Postgres (scripts/enq-verify): manual chase send+log, mark-chased (chaseCount advance), court relabel (flip, clock untouched), handover (clock reset + flip, movement persisted), snooze. PER-ROLE eligibility verified via the real access-scope helpers — business-owner / assigned-only / agency with every cross-scope attempt rejected before mutating. CROSS-PAGE reconciliation: getStalledEnquiries ↔ countEscalatedEnquiries ↔ open-list agree. Not separately clicked through in-browser for every mutation (service/action layer + signed-in render); first-use/onboarding deferred to its programme.",
        ["components/enquiries/EnquiriesTriageList.tsx", "e2e/surface-enquiries-canonical-acceptance.spec.ts", ENQUIRIES_SPEC], ["browser", "automated"]),
      enquiriesEvidence("responsive.widths", "Future Glass Enquiries across the 14-width matrix", "verified",
        "Signed-in isolated harness (2026-12-13, surface-enquiries-canonical-acceptance.spec.ts, harness EXIT=0, 2 passed): the FG Enquiries page renders across the full 14-width matrix (320,375,390,640,768,1022,1023,1024,1280,1440,1600,1800,1920,2560) in BOTH light and dark (28 checks) with no horizontal overflow (documentElement.scrollWidth <= innerWidth), under reduced motion. ALSO verified: expanded-rail agent-section links present at 1440; mobile (375) no overflow (collapsed/narrow rail covered by the matrix's narrow widths); actual browser zoom at 150/175/200% (scrollWidth-clientWidth <= 1); mobile master/detail at 375 (queue sheet opens, selection shows the dossier, reopening returns to the list).",
        ["e2e/surface-enquiries-canonical-acceptance.spec.ts", "components/enquiries/EnquiriesTriageList.tsx"], ["browser", "automated"]),
      enquiriesEvidence("page.manual-evidence", "Keyboard, touch, motion and assistive technology", "not_verified",
        "Signed-in isolated harness (2026-12-13): KEYBOARD verified — no positive tabindex anywhere, Tab reaches an interactive control within the first stops, focused control has a visible outline/ring; REDUCED MOTION verified — the whole matrix ran under prefers-reduced-motion:reduce, a reduced-motion selection change produced no jank (the FG move plugin collapses to 0ms); SLOW-LOAD verified — under CDP throttling the instant shell appears before content streams with no mid-load overflow. OWED (genuinely not automatable here): physical SCREEN-READER / assistive-technology announcements, TOUCH-device evidence, TRUE-COMPOSITE contrast over the translucent glass, and the LIVE background-refresh selection-recovery data cue (the visibilitychange cycle keeps the page intact; the 'Enquiries resolved for …' cue needs a concurrent server-side close and is specimen-covered by EnquiryRefreshRecoverySpecimen, not asserted live).",
        ["e2e/surface-enquiries-canonical-acceptance.spec.ts", "components/enquiries/EnquiriesTriageList.tsx", "components/enquiries/EnquiriesLoading.tsx"], ["browser", "automated"]),
    ],
    blockers: [
      { description: "Backend reliability (§4) implemented + data-layer verified (8/8 chase safeguards; mixed-recipient owner bell per uncertain recipient; relabel no longer re-arms a retained uncertain claim; stampLedger resolves a retained claim). tsc clean.", artifact: ENQUIRIES_SPEC, resolved: true },
      { description: "Claim-marker migration.sql executed verbatim on a disposable Postgres independently of db push (both nullable timestamp columns land). Production application is additive + zero-downtime; NOT yet applied to staging/production (awaiting cutover authorisation).", artifact: "prisma/migrations/20261213141500_enquiry_claim_markers/migration.sql", resolved: true },
      { description: "Signed-in isolated-harness verification for Enquiries (the Reminders/Hub-equivalent surface spec) RESOLVED (2026-12-13, surface-enquiries-canonical-acceptance.spec.ts harness EXIT=0 + scripts/enq-verify 61/61 + 62 jest): FG page renders for a seeded agency director via a test-only authorised-id pin (no production gate); the 14-width light+dark matrix (no overflow), operational round-trips, per-role permission matrix incl. external progression-business members, cross-page count reconciliation, mobile master/detail, keyboard/no-positive-tabindex, reduced motion, slow-load instant-shell, browser zoom 150-200%, and STRUCTURAL application-to-Canonical parity are verified against the reused isolated build with the claim fields present.", artifact: "e2e/surface-enquiries-canonical-acceptance.spec.ts", resolved: true },
      { description: "Owed for FINAL ACCEPTANCE / wider release (does NOT block the restricted cutover once visually approved): rendered application-to-Canonical PIXEL parity (committed visual baseline diff); physical screen-reader / assistive-technology + touch-device evidence and true-composite contrast over the translucent glass; and the LIVE background-refresh selection-recovery data cue (currently specimen-covered, not asserted live).", artifact: ENQUIRIES_SPEC, resolved: false },
      { description: "Cross-surface Future Glass avatar sweep (automated-emails EmailFeedRow/NeedsAttentionPanel/BySaleView, chains CheckInsList/ChainMapPanel, comms CommsActivityFeed + activity ActivityTimeline) — DEFERRED by founder (2026-12-13) to each surface's own page audit; opt-in ActorAvatar approach approved in principle (authoritative role initials; Current + portal preserved). Recorded in docs/POLISH_TBD.md. Not a cutover blocker for Enquiries.", artifact: "docs/POLISH_TBD.md", resolved: true },
      { description: "Pre-deploy check at cutover (read-only, needs founder go-ahead): confirm prod _prisma_migrations records the full historical migration set as applied so `migrate deploy` runs ONLY 20261213141500_enquiry_claim_markers (the history assumes a db-push baseline; PropertyTransaction is never created by a migration, so only a blank-DB replay fails — staging db-push and prod incremental deploy of the additive ALTER are unaffected). Migration NOT yet applied to any real DB; cutover NOT activated.", artifact: "prisma/migrations/20261213141500_enquiry_claim_markers/migration.sql", resolved: false },
    ],
  },
  completions: {
    revision: COMPLETIONS_REVIEW_REVISION,
    visualApproval: {
      revision: COMPLETIONS_REVIEW_REVISION,
      evidence: "Founder: design approved, functionality believed correct; requested a FOCUSED cutover reconciliation, not a new programme (2026-12-14). FOCUSED AUDIT (2026-12-14): Current-vs-FG parity reconciled with no functional regressions — both appearances share getAgentCompletions/getAgentCompletedFiles/getCompletionsMomentum + resolveAgentVisibility and the SAME server actions (completeFileAction, saveCompletionDateAction, saveAgentFeeAction), so persistence + permissions are identical; the FG CompletionsWorkspace is an additive master-detail redesign of the same data. Preserved: momentum/finish-line stats, completing-today command card, completed history, per-file complete / date-edit / fee-set / solicitor view; FG adds master-detail drawer (prev/next), review tray (shared), search, agency filter, column sorting, sale-timeline ribbon, solicitor add/edit + contact editing + email/note compose. Intentional presentation changes (week buckets → sort+filters; per-day chain flag dropped from the schedule but chain info still on the row/drawer) are redesign, not loss. Account types verified: agency / TSP internal / independent progression business fee labels + audience, agencyName internal-only, business agencyKey grouping, onboarding variants. Permissions/financial: hideFeeEdit blocks progressor fee edits in FG (client + server); viewerFeePence audience-scoped (no cross-tenant fees, Law 7); internal-only funds fields gated isInternalStaff; All/My via vis. CUTOVER WIRING (mechanical, mirrors Enquiries): COMPLETIONS_FG_CUTOVER (defaults OFF, authorised two identities, non-impersonating, impersonation-safe) added to experimental-appearance.ts; page.tsx fg = completionsFgCutover || enabled with every FG-gating appearance.enabled → fg (render gate, fee conditionals, data-load catch) + the dev switch removed under cutover; loading.tsx matched. CAVEAT (Finding A, not a code change): the FG completion operational-feedback island lives in the Future Glass shell, so activate COMPLETIONS_FG_CUTOVER alongside SHELL_FG_CUTOVER (or the account's opt-in on). Finding B (pre-existing, left alone per Law 5): the legacy isFounder embedded preview becomes dead for the founder post-cutover. OWED (does NOT block the restricted cutover): signed-in cutover render + responsive matrix (verification in progress), live-mutation round-trips, physical a11y/touch, rendered pixel parity. Not yet committed/pushed/deployed (awaiting founder approval of the report).",
    },
    requirements: [
      completionsEvidence("components.page-reconciliation", "FG CompletionsWorkspace vs Current grouped layout", "verified",
        "Focused reconciliation (2026-12-14): the FG path renders CompletionsReviewTrayProvider + onboarding + CompletionsWorkspace (overview/performance, collection, today details, detail drawer); the Current path renders PageHeader+stat pills + Momentum + CompletingTodayCard + Timeline + GroupList + CompletedSection. Both resolve to the same shared services + server actions. Parity preserved, FG additive. Source reconciliation, not rendered parity.",
        ["app/agent/completions/page.tsx", "components/completions/CompletionsWorkspace.tsx", "components/completions/FutureGlassCompletions.tsx"]),
      completionsEvidence("components.registered", "FG completion components + composition", "verified",
        "All FG completion components are registered in acceptance-registry.ts (completions-overview, completions-collection, completion-journey, completions-detail, completions-today, completions-states, completion-fee-editor, completion-date-menu, completion-email-dialog, completion-note-dialog, completion-review-tray) under the fg-completions composition (lifecycle in_refinement, not yet signed off). No unregistered FG completion component found. Source-level registration only; recursive variant acceptance + rendered parity outstanding.",
        ["app/dev/components/align/acceptance-registry.ts", "components/completions/FutureGlassCompletions.tsx"]),
      completionsEvidence("functional.rules", "Completion / date-edit / fee-set / solicitor workflows", "verified",
        "FG and Current call the IDENTICAL server actions (completeFileAction, saveCompletionDateAction, saveAgentFeeAction) + shared counts/urgency/momentum/fee math, so persistence + calculations are the same by construction (retained shared-service evidence from Hub/Reminders/Enquiries). Confirmed by source reconciliation; signed-in live-mutation round-trips in FG are owed.",
        ["app/agent/completions/page.tsx", "components/completions/CompletionsWorkspace.tsx"]),
      completionsEvidence("integration.isolation", "Permissions, financial visibility, tenant isolation, account types", "verified",
        "hideFeeEdit (isProgressor) blocks progressor fee edits in the FG drawer footer + CompletedFeeCell (client) and the server rejects it; viewerFeePence is audience-scoped server-side (the viewer only loads its own files via txWhere(vis)), so FG overview/group totals contain no other tenant's fees (Law 7); internal-only funds fields spread only if isInternalStaff; All/My honoured via vis before the appearance branch; fee audience labels correct for agency / tsp / business. Signed-in per-role render is owed.",
        ["app/agent/completions/page.tsx", "lib/services/agent.ts"]),
      completionsEvidence("page.operational-parity", "Signed-in FG cutover render for the authorised identities", "verified",
        "Signed-in isolated harness (2026-12-14, surface-completions-canonical-audit.spec.ts, 3/3, clean production build): with COMPLETIONS_FG_CUTOVER on, FUTUREGLASS_AUTHORIZED_USER_ID pinned to the seeded Hartwell director and the opt-in pref OFF, /agent/completions renders the FG CompletionsWorkspace (NOT the Current grouped layout), the appearance switch is removed, core surfaces render, and selecting a row opens the detail drawer inside the FG shell. The cutover flag alone triggers FG. tsc 0 errors across the whole candidate. UI-driven live-mutation round-trips (complete/date/fee persistence) in FG are owed — the services/actions are the shared, already-verified ones.",
        ["app/agent/completions/page.tsx", COMPLETIONS_SPEC]),
      completionsEvidence("responsive.widths", "FG Completions across the width matrix, both themes", "verified",
        "Signed-in isolated harness (2026-12-14, surface-completions-canonical-audit.spec.ts): the FG Completions page under the cutover has no horizontal overflow across the width set (375/768/1024/1440/1920) in BOTH light and dark.",
        ["app/agent/completions/page.tsx", COMPLETIONS_SPEC], ["browser", "automated"]),
      completionsEvidence("integration.page-specimens", "Rendered application-to-Canonical pixel parity", "not_verified",
        "Owed. A committed rendered application-to-Canonical visual baseline diff for Completions has not been produced; structural parity follows from the shared registered implementations.",
        ["app/dev/components/align/acceptance-registry.ts", COMPLETIONS_SPEC]),
      completionsEvidence("page.manual-evidence", "Keyboard, touch, motion and assistive technology", "not_verified",
        "Owed. Physical screen-reader / touch evidence + true-composite glass contrast for the FG Completions page have not been captured signed-in.",
        ["components/completions/CompletionsWorkspace.tsx", COMPLETIONS_SPEC]),
    ],
    blockers: [
      { description: "Focused Current-vs-FG reconciliation complete (2026-12-14): parity preserved, no functional regressions, no broken account type, no fee/visibility leak; shared services + server actions identical.", artifact: "app/agent/completions/page.tsx", resolved: true },
      { description: "COMPLETIONS_FG_CUTOVER wiring implemented (gate + page + loading), code-only (no migration). Not yet committed/pushed/deployed — awaiting founder approval of the report + the established isolated-worktree promotion.", artifact: "lib/agent/experimental-appearance.ts", resolved: false },
      { description: "Finding A (caveat, not a code change): the FG completion operational-feedback island lives in the Future Glass shell — activate COMPLETIONS_FG_CUTOVER alongside SHELL_FG_CUTOVER (or the account's opt-in on) so completion confirmations surface in the nav island.", artifact: "components/layout/futureglass/shell-feedback.tsx", resolved: false },
      { description: "Signed-in cutover render + responsive matrix VERIFIED (2026-12-14, surface-completions-canonical-audit.spec.ts 3/3 + clean production build + tsc 0 errors): the flag alone triggers the FG workspace, switch removed, detail drawer opens, no overflow both themes.", artifact: COMPLETIONS_SPEC, resolved: true },
      { description: "Owed for final acceptance (does NOT block the restricted cutover): FG UI-driven live-mutation round-trips (complete/date/fee persistence — services/actions are the shared verified ones), physical assistive-technology / touch evidence + true-composite glass contrast, and rendered pixel parity.", artifact: COMPLETIONS_SPEC, resolved: false },
    ],
  },
  hub: {
    revision: HUB_FINAL_REVIEW_REVISION,
    visualApproval: {
      revision: HUB_FINAL_REVIEW_REVISION,
      evidence: "Ellis formally signed off the standard Hub visual design and layout (incl. Your clients). FUNCTIONAL ACCEPTANCE (2026-12-12): the approved shared corrections are implemented and verified — attention-count unique-sales, savedHours consolidation, demo-exclusion + drill-down reconciliation, financial honesty throughout (pipeline value, Wins, forecast fees, service-split income, both Your-clients), chase email-send idempotency + SendGrid tracking + honest feedback, the permanent GOV.UK DB-backed working-day calendar + fees.ts Europe/London fix, and client/server date-preview consistency (tsc clean; targeted Jest green; migration executed on a disposable DB; production build clean). RESTRICTED CUTOVER (2026-12-12): Future Glass set as the sole Hub appearance for the two authorised identities via a reversible, impersonation-safe, Hub-only mechanism, signed-in-verified (see page.restricted-cutover). First-use, onboarding and sender setup remain deferred to a separate programme (confirmed non-blocking for the two identities). Open: screen-reader/assistive-technology evidence and rendered app-to-specimen visual parity. OPERATIONAL POSITIVE-EMPTY CORRECTION (2026-12-14): the consolidated Operational-checks all-clear now renders the canonical compact positive-empty — CompactEmpty tone=\"positive\" with the canonical filled CheckCircle in a green --agent-success tile (was a plain neutral Check) — at the section's compact proportions; the all-clear eligibility (every applicable queue availability===\"ready\" AND zero rows) is unchanged. Both the live Hub (HubOperationalLive) and the Canonical specimen (HubOperationalSectionSpecimen) render the SAME shared HubOperationalSection, so they match by construction; a prefers-reduced-motion rule was added to the shared canonical .hw-pempty/.hw-cempty animations. Verified signed-in (surface-shell-canonical-audit.spec.ts: filled CheckCircle in a green tile, both themes). APPLICATION-SHELL CUTOVER (2026-12-14): a new SHELL_FG_CUTOVER gate (lib/agent/experimental-appearance.ts, defaults OFF, authorised-two-identities + non-impersonating, impersonation-safe) makes the Future Glass shell (top + left nav) the sole shell app-wide for the two identities, INDEPENDENT of each page's content cutover — pages whose content isn't cut over keep Current content inside the FG shell. Only app/agent/layout.tsx reads it (shell = shellFgCutover || enabled). Verified signed-in (surface-shell-canonical-audit.spec.ts, 5/5): FG shell is the sole shell on cut-over + non-cut-over pages wrapping Current content without duplicate nav/header or overflow; it persists across navigation and a page appearance-toggle never swaps it; it holds across the responsive matrix in both themes with no overflow; no positive tabindex; core nav controls (search, account menu, dark-mode, refresh, new-sale, All/My-sales selector, shell feedback island) present. The global help/feedback launcher is a layout sibling (app/agent/layout.tsx, outside <Shell>) rendered identically for both shells, preserved by construction. Independently reversible (unset/false SHELL_FG_CUTOVER); independent of HUB/REMINDERS/ENQUIRIES_FG_CUTOVER. Not yet deployed (awaiting founder approval to push/set Vercel env).",
    },
    requirements: [
      { revision: HUB_FINAL_REVIEW_REVISION, requirement: "components.page-reconciliation", component: "hub",
        variant: "nine registered Hub card renderers", theme: "not applicable", viewport: "not applicable",
        accountRole: "Source review across agency and progression-business compositions", state: "verified", evidence: ["static"],
        artifacts: ["app/dev/canonical/discovery.ts", "app/dev/canonical/page.tsx", "app/dev/canonical/HubCardSpecimens.tsx", "app/dev/canonical/LowerHubSpecimens.tsx", HUB_REPORT],
        note: "All nine cards have independent Canonical entries. Checked the paired application and specimen renderer references. This establishes registration, independently of recursive component acceptance or visual parity." },
      { revision: HUB_FINAL_REVIEW_REVISION, requirement: "components.registered", component: "hub",
        variant: "all 15 Hub cards and their declared dependencies", theme: "not applicable", viewport: "not applicable",
        accountRole: "Source review of owner and see-all team variants", state: "verified", evidence: ["static"],
        artifacts: ["app/dev/canonical/discovery.ts", "app/dev/canonical/page.tsx", "app/dev/components/align/hub/lower/ClientPortfolioCard.tsx", HUB_REPORT],
        note: "Recursive registration verified by SOURCE INSPECTION across all 15 Hub cards (hub-operational-section + the 5 queue cards, attention, diary, weather, pipeline, wins, forecast, service-split, clients, activity): every id in each card's dependencies array resolves to a registered CANONICAL_INDEX entry (zero dangling ids), and each card's composition.renderedIn points at the same renderer the live Hub imports (LowerWorkspace, ClientPortfolioCard, OperationalWorkspace, HubOperationalSection, align/hub/*). The audited Your clients gap (ContactAvatar, StackedBar, Skeleton) remains resolved. This establishes SOURCE-LEVEL registration ONLY — it does NOT establish rendered, responsive, accessibility or functional compliance, which remain not_verified pending signed-in evidence." },
      { revision: HUB_FINAL_REVIEW_REVISION, requirement: "responsive.widths", component: "hub",
        variant: "signed-in Future Glass document and navigation", theme: "both", viewport: "not applicable",
        accountRole: "Seeded authorised cutover account", state: "verified", evidence: ["browser", "automated"],
        artifacts: ["e2e/surface-hub-canonical-acceptance.spec.ts", "scripts/e2e-isolated.mjs", HUB_REPORT],
        note: "Signed-in isolated harness (2026-12-12): the full 14-width matrix (320,375,390,640,768,1022,1023,1024,1280,1440,1600,1800,1920,2560) passed in BOTH light and dark with reduced motion and no horizontal scroll (documentWidth <= width) on the live Future Glass Hub. Dark was driven via the app's own data-theme mechanism (the production Hub has no toggle button — the earlier 'dark toggle' failure was a test-harness assumption, not an app defect; corrected)." },
      { revision: HUB_FINAL_REVIEW_REVISION, requirement: "functional.parity", component: "hub",
        variant: "first use and sender setup", theme: "not applicable", viewport: "not applicable",
        accountRole: "New agency account or external progression-business owner", state: "not_verified", evidence: ["static"],
        artifacts: ["app/agent/hub/hub-view.tsx", HUB_REPORT],
        note: "Deferred by Ellis to the first-use, onboarding and sender-setup programme after the standard pages. Current mounts role-specific onboarding and sender setup prompts that Future Glass bypasses. Full Current parity remains an applicable release obligation." },
      { revision: HUB_FINAL_REVIEW_REVISION, requirement: "page.operational-parity", component: "hub",
        variant: "signed-in render + operational actions + client-portfolio reconcile", theme: "both", viewport: "not applicable",
        accountRole: "Authorised cutover account + unauthorised agency director", state: "verified", evidence: ["browser", "automated"],
        artifacts: ["e2e/surface-hub-canonical-acceptance.spec.ts", "e2e/surface-hub-client-portfolio.spec.ts", "__tests__/chase-log-idempotency.test.ts", "__tests__/actions/tasks-phase1-boundary.test.ts", "__tests__/actions/milestones-phase1a-boundary.test.ts", HUB_REPORT],
        note: "Signed-in isolated harness (2026-12-12): the Future Glass Hub renders for the authorised account (diary + forecast) and Current renders for an unauthorised director. Client-portfolio roles + agency Files collection reconcile against disposable Postgres (owner vs see-all fee visibility, priced vs missing-price counts, demo excluded). Operational-action persistence/idempotency (chase send + log, snooze, advance, confirm) verified at the action/API layer with isolated data + intercepted email (24/24). Scope: full UI-driven mutation round-trip and screen-reader/assistive-technology parity are not covered here (see blockers)." },
    ],
    blockers: [
      { description: "Deferred release obligation (WIDER RELEASE ONLY, not the restricted cutover): full Current parity for first-use, onboarding and sender setup. Confirmed non-blocking for the two authorised identities — both have active sales (so never the empty first-use state) and sends work via the verified sender fallback.", artifact: HUB_REPORT, resolved: false },
      { description: "Verify the approved Operational checks section on signed-in Future Glass Hub, including account-scoped record IDs, action permissions and counts — RESOLVED: signed-in isolated harness renders the FG Hub + Operational checks; client-portfolio account/financial scoping reconciles against disposable Postgres; chase/snooze/advance/confirm persistence + idempotency verified with isolated data + intercepted email (24/24).", artifact: HUB_REPORT, resolved: true },
      { description: "Complete current signed-in role + operational + responsive parity evidence — RESOLVED for role (authorised vs unauthorised), operational (persistence/idempotency suites) and responsive (14-width both themes). STILL OPEN: screen-reader/assistive-technology evidence and rendered application-to-specimen visual parity (automated a11y only; no manual AT pass).", artifact: HUB_REPORT, resolved: false },
      { description: "Verify a clean isolated production build and smoke the signed-in routes — RESOLVED: scripts/e2e-isolated.mjs compiled a clean isolated production build (.next-e2e) and served the signed-in routes (/login, /agent/hub) that the specs drove; the BankHoliday migration SQL was independently executed on a fresh disposable Postgres (table + indexes + unique enforcement).", artifact: HUB_REPORT, resolved: true },
    ],
  },
};

export const SPECIMEN_REVIEWS: Readonly<Record<string, Review>> = {
  "client-invoices-ledger": {
    revision: "Client invoice actions · 2026-12-31",
    requirements: [{
      state: "verified", requirement: "responsive.reflow", component: "client-invoices-ledger",
      revision: "Client invoice actions · 2026-12-31", variant: "Paid, awaiting payment and void with PDF menu open",
      theme: "light", viewport: { width: 390, height: 900 }, accountRole: "Synthetic progression owner",
      evidence: ["browser", "responsive", "automated"],
      artifacts: ["e2e/mcp-auth-roundtrip.spec.ts", "docs/active/connected-intelligence/evidence/invoice-status/phone.png", "docs/active/connected-intelligence/evidence/invoice-status/desktop.png", "docs/active/connected-intelligence/evidence/invoice-status/canonical.png"],
      note: "Chromium at 390 and 1280 px with the shared row menu. The void row and menu fit the viewport. Simulated payments and PDF in Canonical. Dark ledger, physical devices, assistive technology, dependency acceptance and visual review remain open.",
    }],
  },
  "mcp-connection-review": {
    revision: "MCP personal tasks · 2026-12-31",
    requirements: [{
      state: "verified", requirement: "responsive.reflow", component: "mcp-connection-review",
      revision: "MCP personal tasks · 2026-12-31", variant: "Personal to-dos, drafts and the two other opt-ins",
      theme: "both", viewport: { width: 360, height: 780 }, accountRole: "Synthetic agency director",
      evidence: ["browser", "responsive", "automated"],
      artifacts: ["e2e/mcp-auth-roundtrip.spec.ts", "docs/active/connected-intelligence/evidence/personal-tasks/light.png", "docs/active/connected-intelligence/evidence/personal-tasks/dark.png"],
      note: "Chromium at 360 × 780 in light mode and 1280 × 960 in dark mode. Options start clear and work by keyboard. Vertical scrolling is available. Screen reader, physical device and owner review remain open.",
    }],
  },
  "auth-viewport": {
    revision: "Mobile Auth viewport · 2026-12-28",
    requirements: [{
      state: "verified", requirement: "responsive.reflow", component: "auth-viewport",
      revision: "Mobile Auth viewport · 2026-12-28", variant: "Registration at rest and with validation",
      theme: "light", viewport: { width: 393, height: 736 }, accountRole: "Signed out",
      evidence: ["browser", "responsive", "automated"],
      artifacts: ["e2e/auth-mobile-layout.spec.ts", "docs/design-system/WELCOME_JOURNEY.md"],
      note: "WebKit and Chromium fit the form at rest. The document can grow for guidance, validation and a reduced viewport. Physical iPhone and owner review remain open.",
    }, {
      state: "verified", requirement: "interaction.motion", component: "auth-viewport",
      revision: "Mobile Auth viewport · 2026-12-28", variant: "First cookie notice on Sign in",
      theme: "light", viewport: { width: 390, height: 690 }, accountRole: "Signed out",
      evidence: ["browser", "responsive", "automated"],
      artifacts: ["e2e/auth-mobile-layout.spec.ts", "docs/design-system/WELCOME_JOURNEY.md"],
      note: "Checked the first visible height, the right-hand entrance, the reduced-motion fade and focus after closing preferences. Physical phone review remains open.",
    }],
  },
  "sale-intake": {
    revision:"Add Sale · staging",
    requirements:[{state:"not_verified",requirement:"page.manual-evidence",component:"sale-intake",revision:"Add Sale · staging",variant:"Welcome and general entry",theme:"both",viewport:"not applicable",accountRole:"Professional",evidence:["static"],artifacts:["docs/design-system/ADD_SALE.md"],note:"Owner and physical device review pending."}],
  },
  "welcome-journey": {
    revision:"Welcome · email choices and personal test · spacing review",
    requirements:[{state:"not_verified",requirement:"page.manual-evidence",component:"welcome-journey",revision:"Welcome · email choices and personal test · spacing review",variant:"Onboarding and replay",theme:"both",viewport:"not applicable",accountRole:"Professional",evidence:["browser","responsive","automated"],artifacts:["docs/design-system/WELCOME_JOURNEY.md","e2e/surface-welcome-canonical-acceptance.spec.ts"],note:"Check the single preview eye, sender identity, timing reveal, glass tabs and paired actions in both themes. All five rows fit at 375 × 667 and 390 × 690. The Canonical footer stays quiet until a simulated test starts. Physical device and inbox review remain open."}],
  },
  "shared-floating-label-input": {
    revision:"Paired fields 2026-12-18",
    visualApproval:{revision:"Paired fields 2026-12-18",evidence:"Owner visual approval on 18 December 2026. See docs/design-system/FIRST_CLIENT_FIELDS.md."},
    requirements:[{state:"not_verified",requirement:"page.manual-evidence",component:"shared-floating-label-input",revision:"Paired fields 2026-12-18",variant:"Standard and compact",theme:"both",viewport:"not applicable",accountRole:"Isolated owner",evidence:["static"],artifacts:["docs/design-system/FIRST_CLIENT_FIELDS.md"],note:"Signed-in acceptance and release remain separate."}],
  },
  "hub-card-forecast": {
    revision: HUB_FORECAST_REVISION,
    requirements: [
      { revision: HUB_FORECAST_REVISION, requirement: "functional.rules", component: "hub-card-forecast",
        variant: "shared Current and Future Glass forecast service", theme: "not applicable", viewport: "not applicable",
        accountRole: "Synthetic agency viewer with own-file scope", state: "not_verified", evidence: ["automated", "static"],
        artifacts: ["__tests__/hub-weekly-forecast.test.ts", "e2e/surface-hub-canonical-acceptance.spec.ts", "lib/services/hub.ts", HUB_REPORT],
        note: "Service regressions passed for same-day bounds, override precedence and London Monday allocation across both clock changes. Disposable Postgres confirmed same-day inclusion, override allocation, and exclusion of elapsed overrides, confirmed exchanges and sales outside own-file scope. The complete signed-in role matrix remains open." },
      { revision: HUB_FORECAST_REVISION, requirement: "integration.data", component: "hub-card-forecast",
        variant: "shared application service with disposable Postgres data", theme: "not applicable", viewport: "not applicable",
        accountRole: "Isolated agency viewer with own-file scope", state: "verified", evidence: ["automated", "static"],
        artifacts: ["app/agent/hub/hub-view.tsx", "lib/services/hub.ts", "e2e/surface-hub-canonical-acceptance.spec.ts", HUB_REPORT],
        note: "Current and Future Glass both call getHubWeeklyForecast. The service returned the expected property rows and fee amounts from the disposable database." },
      { revision: HUB_FORECAST_REVISION, requirement: "accessibility.keyboard", component: "hub-card-forecast",
        variant: "populated forecast fixture in Chromium with reduced motion", theme: "light", viewport: { width: 768, height: 720 },
        accountRole: "Fixture, no signed-in account", state: "not_verified", evidence: ["browser"],
        artifacts: ["e2e/canonical.fixture.spec.ts", HUB_REPORT],
        note: "Enter opened the week details and Escape restored trigger focus. At 375×720 dark, emulated touch opened and closed details and distinguished empty and unavailable states. Full traversal and physical touch remain open." },
    ],
  },
  "hub-card-diary": {
    revision: HUB_REVIEW_REVISION,
    requirements: [
      { revision: HUB_REVIEW_REVISION, requirement: "integration.fixture-isolation", component: "hub-card-diary",
        variant: "synthetic Diary preview", theme: "not applicable", viewport: "not applicable", accountRole: "Fixture, no signed-in account",
        state: "verified", evidence: ["automated", "static"], artifacts: ["__tests__/hub-diary-preview.test.ts", HUB_REPORT],
        note: "Every synthetic Diary handler is replaced. Confirmation, revision, recalculation, completion date and snooze reach zero live callbacks. Synthetic links are removed." },
      { revision: HUB_REVIEW_REVISION, requirement: "states.action", component: "hub-card-diary",
        variant: "blocked confirmation and per-day dismissal", theme: "both", viewport: "not applicable", accountRole: "Fixture, no signed-in account",
        state: "not_verified", evidence: ["browser"], artifacts: ["e2e/canonical.fixture.spec.ts", HUB_REPORT],
        note: "Blocked exchange retained its input at 768px light. Snooze survived a remount and could be revealed and restored at 375px dark. Canonical also exercised successful completion and failed and successful completion-date edits using simulated responses. Full authorised action matrix remains open." },
    ],
  },
  "hub-card-attention": {
    revision: HUB_REVIEW_REVISION,
    requirements: [
      { revision: HUB_REVIEW_REVISION, requirement: "functional.disclosures", component: "hub-card-attention",
        variant: "survey and valuation disclosure", theme: "light", viewport: { width: 390, height: 720 },
        accountRole: "Fixture, no signed-in account", state: "verified", evidence: ["browser"],
        artifacts: ["e2e/canonical.fixture.spec.ts", HUB_REPORT], note: "Expanded seven represented results from five using Enter, then collapsed to five." },
    ],
  },
  "hub-card-clients": {
    revision: HUB_CLIENTS_REVISION,
    requirements: [
      { revision: HUB_CLIENTS_REVISION, requirement: "components.registered", component: "hub-card-clients",
        variant: "populated rows and loading placeholders", theme: "not applicable", viewport: "not applicable",
        accountRole: "Source review of owner and see-all team variants", state: "verified", evidence: ["static"],
        artifacts: ["app/dev/canonical/discovery.ts", "app/dev/components/align/hub/lower/ClientPortfolioCard.tsx", HUB_REPORT],
        note: "The avatar, proportional bar and skeleton now have source-backed entries and are declared dependencies of this card. Application renderers, states and styles are unchanged." },
      { revision: HUB_CLIENTS_REVISION, requirement: "integration.page-specimens", component: "hub-card-clients",
        variant: "owner, team, zero, partial, many agencies, empty, loading and unavailable", theme: "both", viewport: "not applicable",
        accountRole: "Isolated Chromium fixture reviewer",
        state: "not_verified", evidence: ["browser", "static"],
        artifacts: [HUB_REPORT, "app/dev/canonical/LowerHubSpecimens.tsx", "e2e/canonical.fixture.spec.ts"],
        note: "The same renderer and Canonical fixture models passed Chromium checks from 320 to 768 pixels, with and without reduced motion. Signed-in application-to-specimen visual parity remains open." },
      { revision: HUB_CLIENTS_REVISION, requirement: "integration.parity-env", component: "hub-card-clients",
        variant: "shared application and Canonical composition renderer", theme: "both", viewport: "not applicable",
        accountRole: "Isolated Chromium fixture reviewer", state: "verified", evidence: ["static", "browser"],
        artifacts: ["app/dev/components/align/hub/lower/LowerWorkspace.tsx", "app/dev/canonical/LowerHubSpecimens.tsx", "e2e/canonical.fixture.spec.ts"],
        note: "Hub and Canonical import the same ClientPortfolioCard. Canonical supplies local fixture data and owns replay." },
      { revision: HUB_CLIENTS_REVISION, requirement: "functional.rules", component: "hub-card-clients",
        variant: "owner and see-all member projection with assigned-only and feature gates", theme: "not applicable", viewport: "not applicable",
        accountRole: "Synthetic external owner and team-member service fixtures", state: "not_verified", evidence: ["automated", "static"],
        artifacts: ["__tests__/hub-client-portfolio.test.ts", "e2e/surface-hub-client-portfolio.spec.ts", "lib/services/hub-client-portfolio.ts", HUB_REPORT],
        note: "Unit and disposable Postgres checks verified role gating, financial projections and matching active-file counts. The database excluded completed, demo and foreign-business files. Signed-in browser role and navigation verification remains open." },
    ],
  },
  "hub-reminder-popover": {
    revision: HUB_REVIEW_REVISION,
    requirements: [
      { revision: HUB_REVIEW_REVISION, requirement: "accessibility.keyboard", component: "hub-reminder-popover",
        variant: "signed-in reminder row menu", theme: "light", viewport: "not applicable", accountRole: "Authorised Hub account",
        state: "not_verified", evidence: ["browser"], artifacts: [HUB_REPORT],
        note: "Enter focused the first action in the portal and Escape restored focus. Full key traversal, pointer, touch and assistive-technology checks remain open." },
    ],
  },
  "hub-card-weather": {
    revision: HUB_REVIEW_REVISION,
    requirements: [
      { revision: HUB_REVIEW_REVISION, requirement: "functional.recovery", component: "hub-card-weather",
        variant: "postcode editor and provider failure", theme: "dark", viewport: { width: 375, height: 720 },
        accountRole: "Fixture, no signed-in account", state: "not_verified", evidence: ["browser"],
        artifacts: ["e2e/canonical.fixture.spec.ts", HUB_REPORT],
        note: "Fixture retains invalidated input, returns focus on Escape and exposes provider retry. Live provider and preferences were not exercised." },
    ],
  },
};

export function reviewErrors(review: Review, component: string): string[] {
  const seen = new Set<string>();
  return review.requirements.flatMap((record) => {
    const problems: string[] = [];
    if (!REQUIREMENTS.some(({ id }) => id === record.requirement)) problems.push("unknown requirement");
    if (seen.has(record.requirement)) problems.push("duplicate requirement result");
    seen.add(record.requirement);
    if (record.revision !== review.revision || record.component !== component) problems.push("incorrect revision or subject");
    if (![record.revision, record.variant, record.accountRole, record.note, ...record.artifacts].every((value) => value.trim()) ||
        !record.artifacts.length || !record.evidence.length) problems.push("incomplete evidence");
    if (record.viewport !== "not applicable" &&
        (!Number.isFinite(record.viewport.width) || !Number.isFinite(record.viewport.height) ||
         record.viewport.width <= 0 || record.viewport.height <= 0)) problems.push("invalid viewport");
    if (record.state === "accepted_exception" && !record.exceptionApproval?.trim()) problems.push("exception approval missing");
    return problems.map((problem) => `${component}/${record.requirement}: ${problem}`);
  });
}

export function pageCompletion(review?: Review, component = "") {
  const valid = review && reviewErrors(review, component).length === 0 ? review : undefined;
  const rows = REQUIREMENTS.map((requirement) => ({
    requirement,
    result: valid?.requirements.find((entry) => entry.requirement === requirement.id),
  }));
  const verification = rows.filter(({ requirement }) => ![
    "page.visual-approval", "page.final-acceptance", "page.release-readiness",
  ].includes(requirement.id));
  const counts = {
    verified: verification.filter(({ result }) => result?.state === "verified").length,
    exceptions: verification.filter(({ result }) => result?.state === "accepted_exception").length,
    failed: verification.filter(({ result }) => result?.state === "failed").length,
    outstanding: verification.filter(({ result }) => !result || result.state === "not_verified").length,
    notApplicable: verification.filter(({ result }) => result?.state === "not_applicable").length,
  };
  const applicable = verification.length - counts.notApplicable;
  const completed = counts.failed === 0 && counts.outstanding === 0 && applicable > 0;
  const blockers = review?.blockers?.filter(({ resolved }) => !resolved) ?? [];
  const decisionCurrent = (decision?: Decision) => Boolean(valid && decision &&
    decision.revision === valid.revision && decision.evidence.trim());
  const visuallyApproved = decisionCurrent(valid?.visualApproval);
  const finallyAccepted = completed && visuallyApproved && decisionCurrent(valid?.finalAcceptance) &&
    !rows.some(({ result }) => result?.state === "failed");
  const releaseReady = finallyAccepted && blockers.length === 0 && decisionCurrent(valid?.releaseDecision);
  return { rows, applicable, ...counts, percent: applicable ? Math.floor(counts.verified / applicable * 100) : null,
    visuallyApproved, finallyAccepted, releaseReady, blockers };
}
