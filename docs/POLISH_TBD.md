# Polish Backlog

The single ledger for deferred polish items. Referenced by [Law 5 (one concern per PR)](../CLAUDE.md#law-5--one-concern-per-pr) and [Law 19 (grandfather generously)](../CLAUDE.md#law-19--grandfather-generously). Adjacent docs keep their existing roles:

| Doc | Keeps | What POLISH_TBD does instead |
|---|---|---|
| [active/TODO.md](active/TODO.md) | Technical roadmap. Planned work. Phase arcs. | — |
| [POST_LAUNCH_FIXES.md](POST_LAUNCH_FIXES.md) | Bug log. Issues found and fixed. | — |
| [active/ELLIS_MANUAL_TODO.md](active/ELLIS_MANUAL_TODO.md) | Manual ops requiring founder action. | — |
| **POLISH_TBD.md** | — | **Deferred polish items with tracked decisions** |

---

## What goes in here

A polish item is something noticed but not yet fixed, where:

- It's not a bug (the system works, but the polish is missing)
- It's not a planned feature (it's a quality gap, not a roadmap item)
- It's not blocked on founder action (that's ELLIS_MANUAL_TODO)
- It has an explicit **decision**: migrate / grandfather / defer (with date)

Every entry gets a tracked decision. No silent drops. This is the doc that stops "we'll come back to that" from becoming "we never came back to that."

Examples:
- "Modal X doesn't use the canonical Modal primitive"
- "Empty state on screen Y is plain text instead of using `EmptyState`"
- "Banner Z has em-dashes in copy"
- "Sidebar field A says 'Awaiting exchange' but should match the verb tense of the surrounding fields"
- "Hover state on the round-chip is missing on mobile"

What does NOT go in here:
- Bugs (those go to POST_LAUNCH_FIXES.md)
- Roadmap items (those go to TODO.md)
- Manual ops (those go to ELLIS_MANUAL_TODO.md)
- Items that are about to be fixed in the current PR (just fix them)

---

## Format

Each entry is a row in the table below. Five fields per row:

| Field | What it captures |
|---|---|
| **Surface** | The route or component the polish item lives on |
| **Opportunity** | One-line description of what's missing or wrong |
| **Decision** | `migrate` / `grandfather` / `defer-Qx` / `tbd` |
| **Filed** | YYYY-MM-DD the item was added |
| **Notes** | Free-text. Link to PR / commit / discussion if relevant |

The `Decision` field must be set when the item is added. `tbd` is acceptable for a brief window (next quarterly review) — beyond that, the item gets a real decision or it gets removed.

---

## Decision vocabulary

- **`migrate`** — actively planned for remediation. Linked to a BUILD_PLAN phase or a near-term PR.
- **`grandfather`** — known wrong, not safe to change without behavioural risk. Sits here as a permanent record; reviewed quarterly.
- **`defer-Qx`** — defer until the named quarter (e.g. `defer-Q3-2026`). Re-evaluated at that quarter's start.
- **`tbd`** — decision not yet made. Allowed for at most one quarter.
- **`closed`** — item is now resolved (PR landed, component migrated, copy fixed). Move to the bottom "Closed" section with the resolution PR link.

---

## Backlog

### Visual / component-canonicalisation polish

| Surface | Opportunity | Decision | Filed | Notes |
|---|---|---|---|---|
| 56 files using `glass-card` utility class | Migrate to canonical `Card` primitive (per [COMPONENT_LIBRARY_CATALOG §2.1](reference/COMPONENT_LIBRARY_CATALOG.md#21-card--highest-priority)) | migrate | 2026-06-26 | Phase 2 of BUILD_PLAN, Week 1 |
| 54 files using `agent-btn` class | Migrate to canonical `Button` primitive | migrate | 2026-06-26 | Phase 2, Week 2 |
| 18 bespoke `*Modal.tsx` files | Migrate to canonical `Modal` primitive | migrate | 2026-06-26 | Phase 2, Week 3-4 |
| 12 bespoke `*Banner.tsx` files | Migrate to `AgentBanner` (extending props as needed) | migrate | 2026-06-26 | Phase 2, Week 2-3 |
| 6 bespoke `*Drawer.tsx` files | Migrate to canonical `Drawer` primitive | migrate | 2026-06-26 | Phase 2, Week 4-5 |
| 15 files using `agent-acc-*` classes | Migrate to canonical `Accordion` primitive | migrate | 2026-06-26 | Phase 2, Week 5 |
| `transactions/` vs `transactions-v2/` parallel implementations | Decommission v1 once v2 is fully promoted | grandfather | 2026-06-26 | Existing arc; track separately in TODO.md |
| `PanelSkeletons.tsx` inline pulse implementation | Migrate to canonical `Skeleton` primitive | defer-Q3-2026 | 2026-06-26 | Bundle with file-detail Phase 3 remediation |
| Form fields use raw HTML elements with bespoke styling | Extract `Field` / `Input` / `Select` / `TextArea` primitives | defer-Q3-2026 | 2026-06-26 | Designed from real consumer (Phase 3) rather than in vacuum |
| Inline empty states across 4+ surfaces | Migrate to canonical `EmptyState` (already exists) | migrate | 2026-06-26 | Phase 2 sweep |
| Milestone-confirmation notification block duplicated in `confirmMilestoneAction` (app/actions/milestones.ts) and `lib/services/milestone-confirm-notify.ts` | Unify: have `confirmMilestoneAction` call the shared helper too, so the notification set has one source of truth | defer-Q4-2026 | 2026-09-08 | Filed by CC during the reminders-confirm-emails fix. Helper was added so Reminders "Done" sends the same client emails as the Steps tab; the Steps-tab path was left untouched on founder instruction (don't change how it functions), so the block now exists in two places. Drift risk — keep in sync until unified. |

### Voice / copy polish

| Surface | Opportunity | Decision | Filed | Notes |
|---|---|---|---|---|
| Codebase-wide em-dash sweep in prose strings | Replace em-dashes in `.tsx` / `.ts` strings outside comments with commas / colons / full stops | migrate | 2026-06-26 | Mechanical sweep + voice-pass per surface during Phase 3. 2026-08-11: property file page fully cleared (44 strings, commit dbc488b); ~424 prose lines remain app-wide, incl. the LOCKED FALLBACK_REASON strings in lib/services/reminders.ts (need copy sign-off) |
| `RemindersSection.tsx:731` "Chased — next in {n} days" toast | Em-dash separator in a toast. Known outlier per VOICE.md | closed | 2026-06-26 | decision-change: 2026-08-11 fixed in the file-page em-dash sweep (commit dbc488b), now "Chased, next in {n} days" |
| Multiple comm composition strings reference "the system" | Replace with "we'll" / passive voice per VOICE.md | migrate | 2026-06-26 | Sweep alongside em-dash pass |
| Several email subject lines mix em-dash and colon as separators | Standardise on em-dash per VOICE.md (subject lines exempt from ban) | migrate | 2026-06-26 | Voice-pass during chain-email arc continuation |
| Some milestone copy uses "round" as a user-facing noun | Replace with "sale" per 2026-06-04 terminology sweep | defer-Q3-2026 | 2026-06-26 | Audit which strings still reference "round" |
| Several admin-only modal CTAs use "Delete" instead of "Remove" | Replace per VOICE.md | migrate | 2026-06-26 | Sweep during admin surface remediation |

### State coverage polish

| Surface | Opportunity | Decision | Filed | Notes |
|---|---|---|---|---|
| Hub diary | Loading state is generic skeleton; could match the final-shape diary rows for less layout shift | defer-Q3-2026 | 2026-06-26 | Bundle with Hub Phase 3 |
| Portal "Helpful to know" tip cards | First-time state (zero tips would just hide; could show "We'll share tips here as your sale progresses") | defer-Q3-2026 | 2026-06-26 | Bundle with portal Phase 3 |
| File detail Activity tab | Error state when timeline fetch fails is generic | defer-Q3-2026 | 2026-06-26 | Bundle with file-detail Phase 3 |
| AutomatedEmailsCard "paused" state | Has a clear paused state but the visual treatment is fine-as-is; consider whether a stronger "paused" affordance helps agents recognise at a glance | tbd | 2026-06-26 | Discuss before Phase 3 |
| Several surfaces show "—" or "Not set" for null fields | Mixed convention (some surfaces use "—", others "Not set", others italicised "Awaiting exchange") | migrate | 2026-06-26 | Unify during VOICE pass |

### Hover / focus / active polish

| Surface | Opportunity | Decision | Filed | Notes |
|---|---|---|---|---|
| Card hover states inconsistent across consumers | Canonical `Card` primitive will solve this | migrate | 2026-06-26 | Phase 2 |
| `agent-btn` focus ring inconsistent on mobile (touch focus differs from keyboard focus) | Canonical `Button` will normalise | migrate | 2026-06-26 | Phase 2 |
| Several inline `<button>` tags in tables have no hover treatment | Sweep during table-row remediation | defer-Q3-2026 | 2026-06-26 | Bundle with surface Phase 3 |
| Hover-reveal `RoundChip` 3D flip works on desktop, not on touch | Add tap variant for touch devices | defer-Q3-2026 | 2026-06-26 | Bundle with file-detail Phase 3 |

### Mobile (375px) polish

| Surface | Opportunity | Decision | Filed | Notes |
|---|---|---|---|---|
| Hub diary at 375px | Two-column layout breaks. Stacks but the "1 event today" badge falls below the title | defer-Q3-2026 | 2026-06-26 | Bundle with Hub Phase 3 |
| File detail tabs | Horizontal scroll on narrow viewports; tab labels truncate | defer-Q3-2026 | 2026-06-26 | Bundle with file-detail Phase 3 |
| `EditSaleDetailsDrawer` at 375px | Form fields overflow; date pickers don't shrink | defer-Q3-2026 | 2026-06-26 | Bundle with Drawer canonicalisation |

### Open follow-ups (pulled from POST_LAUNCH_FIXES.md)

| Surface | Opportunity | Decision | Filed | Notes |
|---|---|---|---|---|
| `/agent/polish/*` and `/agent/audit/*` reachable in production | Gate behind feature flag or middleware deny-list | migrate | filed 2026-06-05 | Existing entry; tracked from POST_LAUNCH_FIXES.md |
| `/agent/settings` redirect | Confirm nothing in email templates or retention copy still references the bare path | migrate | filed 2026-06-05 | Existing entry |
| Predicted exchange date doesn't recalibrate in first week | Edge case from `B5 (partial)` in POST_LAUNCH_FIXES.md. Behavioural improvement, not a bug | defer-Q3-2026 | filed 2026-04-? | Existing entry |
| Portal "Need anything else?" providers card is buyer-only | Mirror it for sellers buying onward (using the onward postcode, like the existing onward survey card) so onward sellers also get the post-survey providers re-entry | tbd | filed 2026-09-14 | Filed by CC while building the buyer providers card (scoped to buyer per Law 5). Would call `resolveProviderAvailability` with the onward address + add a `vendor && buyingOnward` branch to the gate. |

### Multi-tenant scope review (Phase 1)

| Surface | Opportunity | Decision | Filed | Notes |
|---|---|---|---|---|
| `app/api/notifications/portal/route.ts` | Counts ALL portal-originated internal notes platform-wide for the SP bell. Allowlisted in `__tests__/multi-tenant/access-scope-coverage.test.ts`. Review whether the count should be scoped per agency for non-superadmin SPs | tbd | 2026-06-26 | Surfaced by Phase 1 multi-tenant test |

### From this session's audits (June 2026)

| Surface | Opportunity | Decision | Filed | Notes |
|---|---|---|---|---|
| `OutboundMessage.contactIds String[]` orphan risk on contact delete | Contact deletion cascades cleanly for `ClientChaseState`, `PortalMessage`, `PortalPushSubscription`; sets null on `TransactionDocument.contactId`. The one gap is `OutboundMessage.contactIds` — a plain `String[]` with no FK. Deleted-contact IDs stay in the array. No active read path dereferences them today (verified 2026-07-13), so it isn't a live bug, but the pattern will bite the next feature that resolves IDs against a `Map`. Options: (a) migrate to a proper join table, (b) sweep on delete via a `deleteContact` post-hook. | tbd | 2026-07-13 | Surfaced by the coherence-arc chunk 9 verification. `ChaseTask` itself is transaction-scoped and safe on contact delete. |
| RoundChip "Sale N with X · fell through" | Date suffix dropped because no `tx.withdrawnAt` exists. Add the field + show date | defer-Q3-2026 | 2026-06-17 | Mentioned in RoundChip fix commit message |
| `expectedExchangeDate` semantically conflates "12-week target placeholder" and "user-set forecast" | Consider splitting into two fields, or always treating the default as an unset signal | defer-Q3-2026 | 2026-06-25 | Surfaced during Hub diary fix |
| `tx.completionDate` shown as "Awaiting exchange" pre-exchange — verb tense matches "Awaiting" but neighbour fields are noun-tense | Unify with rest of sidebar's voice (e.g. "Not set until exchange") | tbd | 2026-06-19 | Voice-pass during file-detail Phase 3 |
| Portal tip cards desktop / mobile layout uses `flex gap-3 overflow-x-auto` (horizontal scroll) | Reconsider whether horizontal scroll is the right gesture or vertical-stack is more discoverable | tbd | 2026-06-19 | Bundle with portal Phase 3 |

### Phase 3 Surface 1 grandfathers (file-detail remediation)

| Surface | Opportunity | Decision | Filed | Notes |
|---|---|---|---|---|
| [components/transaction/RelistFileModal.tsx](../components/transaction/RelistFileModal.tsx) | Migrate to canonical `Modal` primitive | grandfather | 2026-06-29 | Multi-stage form with branching paths for chain vs no-chain, onward sale options, and stub-link creation. Migration during Phase 3 Surface 1 carries unacceptable behavioural-diff risk. Per [PLAN.md §"What I'm proposing to grandfather"](phase-3/01-agent-file-detail/PLAN.md). Re-evaluated next quarterly review (2026-09-26) |
| [components/milestones/ReconciliationDrawer.tsx](../components/milestones/ReconciliationDrawer.tsx) | Migrate to canonical `Drawer` primitive | grandfather | 2026-06-29 | Reconciliation flow has unique business logic (per-milestone reconcile checkbox, commit-all rollback path, post-commit ExchangeCelebration handoff). Behavioural-diff risk too high to bundle into Phase 3 Surface 1. Re-evaluated 2026-09-26 |
| [components/transaction/EditSaleDetailsDrawer.tsx](../components/transaction/EditSaleDetailsDrawer.tsx) | Migrate to canonical `Drawer` primitive | grandfather | 2026-06-29 | Per-section unsaved-state with three-option close prompt (Save all / Discard / Keep editing). Composer pattern doesn't fit `<Drawer>` cleanly without prompt logic spilling into the primitive. Re-evaluated 2026-09-26 |
| [components/transaction/RecentActivityWidget.tsx](../components/transaction/RecentActivityWidget.tsx) "No activity yet" inline empty | Migrate to `EmptyState compact` | grandfather | 2026-06-30 | EmptyState compact mode (icon + py-6 + sm font) is visually heavier than the existing 12px italic muted text. Adopting it would regress the dense list affordance. Surfaced during Wave A2. Re-evaluated 2026-09-26 |
| [components/milestones/MilestonePanel.tsx](../components/milestones/MilestonePanel.tsx) section + Skipped accordion headers | Migrate to canonical `Accordion.Header` | grandfather | 2026-06-30 | Existing headers are two-zone (left: dot + label, right: badge + chevron). `Accordion.Header` wraps children in a single flex container + appends its own CaretDown chevron — would break the two-zone layout. Primitive API gap. Surfaced during Wave A3. Re-evaluated 2026-09-26 once `Accordion.Header` supports `leading` / `trailing` slots or a `noWrap` opt-out |
| [components/todos/ManualTaskList.tsx](../components/todos/ManualTaskList.tsx) "Done" inline accordion body | Migrate to canonical `Accordion.Body` | grandfather | 2026-06-30 | The toggle is an external "Show N done / Hide done" link sibling, not a clickable header on the body. `Accordion` compound API assumes Header + Body coupled. Primitive API gap (headless body). Surfaced during Wave A3. Re-evaluated 2026-09-26 |
| [components/todos/AddManualTaskForm.tsx](../components/todos/AddManualTaskForm.tsx) "+ Add task" button | Migrate to canonical `Button` | grandfather | 2026-06-30 | Uses `agent-btn-ghost-bordered` — variant not exposed by `Button` primitive (variants today: primary/secondary/ghost/danger). Adding `ghost-bordered` to the variant union is straightforward but it's a primitive-surface change not in this remediation's scope. Surfaced during Wave A3. Re-evaluated 2026-09-26 |
| [components/reminders/RemindersSection.tsx](../components/reminders/RemindersSection.tsx) group / Snoozed / Completed accordion headers | Migrate to canonical `Accordion.Header` | grandfather | 2026-06-30 | Same primitive gap as MilestonePanel: two-zone headers (left label+badge, right Show/Hide link) and the toggle lives on an explicit inner button, not the whole header. `Accordion.Header` would force the whole header to be the toggle (UX change) AND collapse the two zones into a single flex-gap row (layout regression). Surfaced during Wave A4. Re-evaluated 2026-09-26 |
| [components/reminders/AutomatedEmailsCard.tsx](../components/reminders/AutomatedEmailsCard.tsx) accordion header | Migrate to canonical `Accordion.Header` | grandfather | 2026-06-30 | Two-zone header (left icon+label, right Show/Hide button with custom CaretDown). Same Accordion.Header layout collision as above; additionally the existing built-in chevron from `Accordion.Header showChevron={true}` would conflict with the custom CaretDown inside the Show/Hide button. Surfaced during Wave A4. Re-evaluated 2026-09-26 |

### Phase 3 Surface 2 grandfathers (hub remediation)

| Surface | Opportunity | Decision | Filed | Notes |
|---|---|---|---|---|
| [app/agent/hub/page.tsx](../app/agent/hub/page.tsx) + [loading.tsx](../app/agent/hub/loading.tsx) `agent-glass` / `agent-glass-strong` / `agent-glass-light` chrome (15 instances) | Migrate to canonical `<Card variant="...">` | grandfather | 2026-06-30 | The hub's `agent-glass*` utilities are visually distinct from the Card primitive's `glass-card` chrome: different blur (24px vs 40px), different background tokens, different shadow, different radius (14px vs 12px). Card primitive `variant="glass"` does NOT map. Per [PLAN.md Option B](phase-3/02-agent-hub/PLAN.md), the hub keeps `agent-glass*` until the Card primitive grows a `variant="agent-glass"` extension (or until the agent-glass system gains a second consumer worth a primitive). Hub is the daily landing page so visible chrome shifts are high-stakes. Surfaced during Surface 2 audit. Re-evaluated 2026-09-26 |
| [app/agent/hub/page.tsx](../app/agent/hub/page.tsx) "Add a sale" + "New sale" `<Link className="agent-btn">` instances (3) | Migrate to canonical `<ButtonLink>` primitive | grandfather | 2026-06-30 | Button primitive renders `<button>` only. Link-shaped buttons explicitly out-of-scope per `components/ui/Button.tsx` comment. Three hub instances are link-styled buttons that need a `ButtonLink` primitive to migrate cleanly. Existing class is correct + safe. Re-evaluated 2026-09-26 |
| [app/agent/hub/page.tsx](../app/agent/hub/page.tsx) inline empty-state lines (3 of 4) | Migrate to canonical `<EmptyState compact>` | grandfather | 2026-06-30 | "All files have recent activity", "All files are self-managed", welcome-state composer. Each is a single-line text inside an existing card. EmptyState compact (w-8 icon + py-6 + sm-font) is visually heavier and would regress the dense card-row look. Same call as RecentActivityWidget grandfather from Wave A2. Re-evaluated 2026-09-26 |

### Phase 3 Surface 3 grandfathers (reminders / work queue)

| Surface | Opportunity | Decision | Filed | Notes |
|---|---|---|---|---|
| `agent-glass-strong` chrome on Surface 3 (7 instances across `app/agent/work-queue/page.tsx`, `AgentRemindersList.tsx`, `ReminderCard.tsx`, `FileAlertsStrip.tsx`) | Migrate to canonical `<Card variant="...">` | grandfather | 2026-06-30 | Same `agent-glass*` vs `glass-card` mismatch as Surface 2. Decision aligned with Surface 2's Option B per founder sign-off. Surface 3 is now the **second consumer** of the agent-glass system — when a third consumer arrives, the Card-primitive `variant="agent-glass"` extension becomes the clean default. Re-evaluated 2026-09-26 |
| [components/reminders/AgentRemindersList.tsx](../components/reminders/AgentRemindersList.tsx) group section accordion (line ~977) | Migrate to canonical `Accordion.Header` | grandfather | 2026-06-30 | Two-zone header (label + count badge) — same Accordion.Header layout collision as Wave A3/A4 group accordions. Surfaced during Surface 3 audit. Re-evaluated 2026-09-26 |
| [components/reminders/FileAlertsStrip.tsx](../components/reminders/FileAlertsStrip.tsx) strip body accordion (line ~77) | Migrate to canonical `Accordion.Body` | grandfather | 2026-06-30 | Header has internal toggle button (headless-body pattern). Same primitive gap as ManualTaskList "Done" body grandfathered in Wave A3. Re-evaluated 2026-09-26 |
| Snooze + escalate popovers — 4 `createPortal` calls (2 in `AgentRemindersList`, 2 in `ReminderCard`) | Build `<Popover>` primitive then migrate | defer-Q3-2026 | 2026-06-30 | No canonical `<Popover>` primitive exists yet. Different from Modal (anchored to a trigger, not centred/right-anchored). Pattern: open/close state + position via `getBoundingClientRect` + `createPortal`. Currently only the reminders surface uses this — wait for a second/third consumer per Law 14 trigger before building the primitive |

### Phase 3 Surface 4 grandfathers (transaction list)

| Surface | Opportunity | Decision | Filed | Notes |
|---|---|---|---|---|
| `agent-glass-strong` chrome on Surface 4 (3 instances: `app/agent/transactions/page.tsx:233`, `TransactionListWithSearch.tsx:682`, `TransactionTable.tsx:116`) | Migrate to canonical `<Card variant="...">` | grandfather | 2026-06-30 | Same `agent-glass*` vs `glass-card` mismatch as Surfaces 2 + 3. Aligned with Surface 2's Option B per founder sign-off. Surface 4 is now the **third consumer** of the agent-glass system — Law 14 trigger for the Card primitive's `variant="agent-glass"` extension is now active; queue for next primitive-extension batch. Re-evaluated 2026-09-26 |
| Filter / sort / search popovers — 6 `createPortal` calls on Surface 4 (4 in `TransactionListWithSearch`, 1 in `TransactionRowView`, 1 in `RiskBadgeWithPopover`) | Migrate to `<Popover>` primitive when built | defer-Q3-2026 | 2026-06-30 | Extends Surface 3 popover entry. Surface 4 brings total to 10 popovers across 6 files (4 reminders + 6 transactions). Strong Law-14 trigger for the Popover primitive; queued |
| Surface 4 `<Link className="agent-btn">` instances (2: `page.tsx:150` and `:266`, both "New sale") | Migrate to canonical `<ButtonLink>` primitive | grandfather | 2026-06-30 | Extends Surface 2 entry. Total Link-styled `agent-btn` instances now: 5 across hub + transactions list. ButtonLink primitive remains pending |
| TransactionRowView "—" placeholder cells (lines 408, 415) + ForecastStrip empty-month "—" (line 110) | Voice rule exemption — non-prose typography placeholder | grandfather | 2026-06-30 | Same exception VOICE.md grants the "Chased — next in {n} days" toast. Single-character em-dash used as a "no value" affordance, not prose. No action |

### Phase 3 Surface 5 grandfathers (to-do)

| Surface | Opportunity | Decision | Filed | Notes |
|---|---|---|---|---|
| [components/agent/AgentTodoList.tsx](../components/agent/AgentTodoList.tsx) `agent-glass-strong` empty-state card (L143) | Migrate to `<Card variant="agent-glass">` | grandfather | 2026-06-30 | Surface 5 is now the **fourth consumer** of `agent-glass*`. Law 14 trigger for the Card primitive `variant="agent-glass"` extension is now strongly active (page + hub + work-queue + transactions list + to-do = 4 surfaces). Queue extension for the next primitive-batch session. Re-evaluated 2026-09-26 |
| [components/agent/AgentTodoList.tsx](../components/agent/AgentTodoList.tsx) "Show N completed" accordion (L329) | Migrate to canonical `Accordion.Body` | grandfather | 2026-06-30 | Headless-body pattern — toggle is an external button at L320, not a clickable header. Same primitive gap as ManualTaskList "Done" body grandfathered in Wave A3 and FileAlertsStrip in Wave E1. Re-evaluated 2026-09-26 |

### Phase 3 Surface 6 grandfathers (completions)

| Surface | Opportunity | Decision | Filed | Notes |
|---|---|---|---|---|
| Surface 6 `agent-glass` / `agent-glass-strong` cards (4 instances: `app/agent/completions/page.tsx:132` empty card + L154 + L183 ghost groups, `CompletionsGroupList.tsx:48` active group cards) | Migrate to `<Card variant="agent-glass">` | grandfather | 2026-06-30 | Surface 6 is now the **fifth consumer** of `agent-glass*` (hub + work-queue + transactions list + to-do + completions = 5 surfaces). Law 14 trigger is overwhelmingly active. Card primitive `variant="agent-glass"` extension is the next primitive batch's top priority. Re-evaluated 2026-09-26 |
| [components/completions/CompletionsGroupList.tsx:99](../components/completions/CompletionsGroupList.tsx) `<Link className="glass-card">` file row | Build `<CardLink>` primitive then migrate | grandfather | 2026-06-30 | Card primitive renders `<div>`, doesn't support `as` polymorphism for `<Link>` / `<a>`. Same pattern shape as `<Link className="agent-btn">` → ButtonLink-pending. New "CardLink"-pending pattern: when 3+ consumers force the issue, build a polymorphic Card primitive or a CardLink primitive. Currently only this one consumer — defer. Re-evaluated 2026-09-26 |
| [components/completions/CompletionsGroupList.tsx:85](../components/completions/CompletionsGroupList.tsx) urgency-coloured group accordion | Migrate to canonical `Accordion` | grandfather | 2026-06-30 | Uses `agent-acc-hdr` as the clickable header (real Accordion.Header API match) but with custom urgency-colour CSS handling on child elements + custom `agent-acc-summary` span. `Accordion.Header` would need slot support for the leading dot + trailing summary; otherwise migration would collapse the summary into the children flex-gap row. Same shape as the two-zone header gap already grandfathered for MilestonePanel / AutomatedEmailsCard / RemindersSection. Re-evaluated 2026-09-26 |

### Phase 3 Surface 7 grandfathers (auto-emails)

| Surface | Opportunity | Decision | Filed | Notes |
|---|---|---|---|---|
| `agent-kpi-card` utility class used exclusively on Surface 7 | Extract to canonical `<KpiCard>` primitive when a second consumer appears | grandfather | 2026-07-01 | Interactive stat card with hover / active / chevron-rotation-on-hover treatment (CSS at `agent-system.css:466-505`). Distinct from `<Card>` primitive (Card is a static surface; KpiCard is a link/button-shaped card with directional affordance). Currently only Surface 7 uses this pattern. Per Law 14, wait for a second consumer before extraction. Re-evaluated 2026-09-26 |

### Phase 3 Surface 8 follow-up (AppShell parallel routes)

Surface 8 was closed as a no-op in [CLOSURE.md](phase-3/08-internal-dashboard/CLOSURE.md) — `/dashboard` is a 5-line redirect to `/agent/hub`. But this surfaced adjacent work that needs its own audit:

| Surface | Opportunity | Decision | Filed | Notes |
|---|---|---|---|---|
| `app/transactions/[id]/page.tsx` (454 lines) | Parallel AppShell-based file-detail. 1 `glass-card` at L307 + AppShell chrome. Uses the same delegate components as Surface 1 (already migrated). Audit whether it's still an active route or slated for removal | tbd | 2026-07-01 | AppShell.tsx sidebar links to `/transactions/new` so at least the new-sale route is still wired. If `/transactions/[id]` still gets traffic for admin/SP users, needs its own small remediation. If it's dead code, delete. Re-evaluated 2026-09-26 |
| `app/transactions/new/page.tsx` | Parallel AppShell new-sale form | tbd | 2026-07-01 | Same audit question. Sidebar link means it's referenced but not clear if it's still preferred over `/agent/transactions/new-v2` |
| `app/admin/*` (audit, migrate, main) | Founder-only admin surfaces using AppShell. Separate scope from Phase 3 surface remediation | defer-Q3-2026 | 2026-07-01 | These are internal-only tools that were out of the original Phase 3 queue. Bundle into a Phase 3.5 admin-surface pass or leave until the founder decides they need remediation |

### Phase 3 Surface 9 grandfathers (agent admin bundle)

| Surface | Opportunity | Decision | Filed | Notes |
|---|---|---|---|---|
| Surface 9 `agent-glass` cards (2 in `app/agent/analytics/page.tsx` L129 + L144, ghost preview stat cards) | Migrate to `<Card variant="agent-glass">` | grandfather | 2026-07-01 | Extends Surfaces 2-6 chrome entry. Surface 9 is the **6th consumer** of `agent-glass*`. Card primitive variant extension pending. Re-evaluated 2026-09-26 |
| Analytics "+ Submit your first sale" `<Link className="agent-btn">` (`app/agent/analytics/page.tsx:114`) | Migrate to canonical `<ButtonLink>` primitive | grandfather | 2026-07-01 | Extends ButtonLink-pending entry. Total Link-styled `agent-btn` instances now: 6 across hub + transactions list + analytics |

### Partners rebuild grandfathers (2026-08-30)

| Surface | Opportunity | Decision | Filed | Notes |
|---|---|---|---|---|
| Firm cards + firm-detail tiles/rows in [components/agent/PartnersDirectory.tsx](../components/agent/PartnersDirectory.tsx) and [app/agent/partners/[kind]/[id]/page.tsx](../app/agent/partners/%5Bkind%5D/%5Bid%5D/page.tsx) use bespoke inline styles rather than canonical primitives (StatTile, StatusPill, IntelPill, ContactRow, section headings) | Extract to `components/ui` primitives (stat tile, status pill, meta pill) | grandfather | 2026-08-30 | Inherited the original Partners page's inline-style idiom and extended it consistently. Migrating blind carries behavioural-diff risk and there is no live visual baseline yet (dev server was down through the rebuild arc). Re-evaluate once the surface has a rendered baseline + the StatTile/StatusPill primitives exist. Re-evaluated 2026-11-30 |
| Partners "all"-scope internal directory ([app/agent/partners/page.tsx](../app/agent/partners/page.tsx)) is unpaginated | Paginate / cap + "show more" once firm counts grow | defer-Q4-2026 | 2026-08-30 | `kind: "all"` lists every firm on an active file platform-wide. Fine at pre-launch scale (~5 users); revisit before real volume. Filed during PR3 |
| No per-firm "stuck / at-risk files" metric on Partners | Build a per-firm risk rollup (files past expected stage) for the firm cards + detail | tbd | 2026-08-30 | Spec vision item; no per-firm risk metric exists in the codebase, so it is its own build, not part of the rebuild arc. Deferred rather than smuggled into PR3 |

### Architectural / process polish

| Surface | Opportunity | Decision | Filed | Notes |
|---|---|---|---|---|
| `scripts/` dir at 155 files | Cull to ~15, promote diagnostics to admin pages, kill one-offs | migrate | 2026-06-26 | Phase 4 of BUILD_PLAN |
| No `/dev/gallery` route | Build during Phase 2 as the primitive acceptance harness | migrate | 2026-06-26 | Phase 2 deliverable |
| No pre-commit hook for Laws 13/14/15/20/21 | Wire up in Phase 5 (warn-only for 2 weeks first) | migrate | 2026-06-26 | Phase 5 deliverable |
| Visual + behavioural regression in CI | Build harness in Phase 1 | migrate | 2026-06-26 | Law 18; precondition for safe migration |
| `PropertyTransaction.vendorEmailsPaused` / `purchaserEmailsPaused` columns + the vendor/purchaser branches of `setEmailAudiencePaused` | Chase cron reads per-CONTACT pause (`Contact.emailsPausedAt`) since 2026-08-11; the per-side columns are write-only legacy (backfilled at migration `20260814150000`). Drop columns + narrow the action to firm audiences once prod has settled | defer-Q4-2026 | 2026-08-11 | filed by CC during the email-settings drawer build (Law 5, one concern per PR) |
| Internal dashboard file page (`app/transactions/[id]`) still uses the old `PortalConfirmEmailToggle` pill | Agent surface got the email-settings drawer (per-contact pausing); the internal dashboard page kept the old single toggle. Decide whether to port the drawer to that surface | tbd | 2026-08-11 | filed by CC during the email-settings drawer build |

---

## Closed

(Empty at draft time. Resolved entries move here with a PR link and resolution date.)

---

## Quarterly review

Every quarter (Q1 = Jan-Mar, Q2 = Apr-Jun, etc.), the founder + assistant walk this doc:

- **`tbd` items** must get a real decision or be removed.
- **`defer-Qx` items** whose quarter has arrived get re-evaluated. Either move to `migrate` (planned for the new quarter) or `defer-Q<next>` with reason.
- **`grandfather` items** are spot-checked. Have they become safer to migrate? Have new patterns emerged that change the calculus?
- **`migrate` items not yet closed** — flag risk that they're not making progress.

Next review: **2026-09-26** (Q3 review).

---

## Maintenance rules

1. Every closed `migrate` item gets a row in the "Closed" section with PR link + date. Don't delete.
2. When the assistant declines to fix something noticed during other work (because Law 5 — one concern per PR), the temptation goes here as a row.
3. Decisions are durable. If a `grandfather` becomes a `migrate`, append a "decision-change: <date>" note to the Notes column. Don't rewrite history.
4. The doc never falls below 80% non-empty `Decision` fields. If `tbd` count creeps up, the quarterly review pulls it back.
5. New entries from CC sessions get an annotation: "filed by CC during <task>". So decisions made in passing can be traced back.

---

## Future Glass avatar fallbacks — illustrated SVG still on four surfaces (2026-12-13)

During the Enquiries FG cutover the solicitor avatars were migrated to the authoritative
role-based **initials** system (seller's solicitor → seller colour family, buyer's → buyer
family; `ContactAvatar identityRole`). The same illustrated-SVG fallback still appears on four
other Future Glass surfaces and must move to role-based initials **during each surface's own page
audit** (founder-directed 2026-12-13 — do NOT sweep now):

- **Automated emails** — `components/automated-emails/EmailFeedRow.tsx:112`, `NeedsAttentionPanel.tsx:87`,
  `BySaleView.tsx:71,166` (`ContactAvatar` → pass `identityRole` mapped from `recipientRole`; template
  already at `components/automated-emails/EmailDetailDrawer.tsx:367`).
- **Chains** — `components/chain/CheckInsList.tsx:694,712`, `ChainMapPanel.tsx:927` (`ContactAvatar` → `identityRole`).
- **Updates / Comms** — `components/comms/CommsActivityFeed.tsx` (`ActorAvatar`).
- **Activity** — `components/activity/ActivityTimeline.tsx` (`ActorAvatar`).

`ContactInfoPopover.tsx:48` is already correct (`art={false}` + `identityRole`).

**Approved approach (in principle, 2026-12-13):** add an **opt-in** Future Glass mode to `ActorAvatar`
that renders the authoritative role-based initials, **preserving Current and portal appearances**
(the default stays the illustrated art for Current/portal callers — the FG flag is additive, never
changes shared defaults). The `ContactAvatar` surfaces just pass `identityRole` on their FG paths.
Do **not** implement in any file currently being edited by another workstream.

- **Decision:** `defer` — each surface fixed in its own Future Glass page audit; no cross-surface sweep.

---

## Decisions locked at Phase 0 sign-off (2026-06-26)

- **Decision vocabulary:** five values (`migrate` / `grandfather` / `defer-Qx` / `tbd` / `closed`). Locked.
- **Review cadence:** quarterly. Next review **2026-09-26**.
- **`tbd` window:** one quarter maximum. Any `tbd` item older than one quarter at the review either gets a real decision or is removed.

---

## Footnotes

- Companion docs: [CLAUDE.md Laws](../CLAUDE.md#laws), [reference/COMPONENT_LIBRARY_CATALOG.md](reference/COMPONENT_LIBRARY_CATALOG.md), [BUILD_PLAN.md](BUILD_PLAN.md).
- Last updated: 2026-06-26 (Phase 0 sign-off).
