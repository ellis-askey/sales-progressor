# Reminders acceptance

Reviewed 11 December 2026 at 278d2766 with the approved local Reminders corrections. The source fingerprints below identify key working-tree files. The founder approved the reported corrections and previously accepted the overall layout. Current-revision rendered visual approval, final acceptance and release approval remain separate decisions.

## Granular evidence before the shared chase follow-up

| Category | Check | Status | Evidence and limits |
| --- | --- | --- | --- |
| Canonical coverage | Needs your attention, Coming up, On autopilot, Chased and Snoozed | Verified | Five independent gallery entries render the actual RemindersWorkspace through RemindersCardSpecimens. This verifies registration and renderer reuse. |
| Canonical coverage | Declared components and dependencies | Verified | Source inventory resolved 19 relevant roots and 22 entries including their declared dependencies. Source paths, export references, gallery IDs and fixture references resolved. |
| Canonical coverage | Recursive acceptance and variants | Outstanding | Audit actual usage against declared dependency edges, then exercise variants in both themes, including date and chase drawers and all deferred-row actions. |
| Functional | Working-day snooze and three-day lookahead | Verified | reminder-snooze-time.test.ts covers Easter weekend and holidays, autumn clock change and invalid dates. Both appearance modes use addWorkingDays for Coming up. The enquiry action and ordinary reminder share the wake calculation. |
| Functional | Enquiry snooze write and successful return | Outstanding | Source requires a matching active-round milestone update. Verify the persisted timestamp, affected rows, failure feedback and reappearance with isolated database fixtures. |
| Functional | Classification and timing | Verified | classify, chase-escalation, working-day-conversion and reminder-timing-baseline suites passed. This covers the assertions in those suites. |
| Functional | Engine query composition and scheduled path | Verified | The batching suite asserts that the bounded engine query compounds authorised scope with active and non-demo conditions. Source trace confirms page-open passes the bounded query and the scheduled caller still uses the existing unbounded invocation. No scheduled job was triggered. |
| Functional | Signed-in permissions and visibility | Blocked | Shared access-scope suites passed for synthetic roles and demo boundaries. Full Reminders data, All/Mine preference and badge checks for director, negotiator, in-house, external owner, see-all and assigned-only, TSP and stale-assignment cases need an isolated signed-in environment. |
| Functional | Single stale Mark as chased, bulk partial outcomes and rejected extension | Verified | reminder-bulk-actions.test.ts verifies a stale single action, partial bulk outcomes and scoped active-snooze update predicates, including rejection when no row matches. |
| Functional | Stored snooze, extend, wake, clock and tab return | Blocked | Source trace confirms the extension guard, suppressed single Wake all, targeted expiry request and visibility timer. Verify persisted wake, atomic update, elapsed-snooze task regeneration and UK midnight on isolated data. |
| Functional | Filtered counts, disclosure and badges | Outstanding | Attention subtitle, count and visible enquiry records use the same filtered set in source. Runtime search and side changes, more results, zero and partial totals, nav badge refresh and role-dependent counts remain open. |
| Functional | Independent loading, unavailable and retry | Outstanding | Route source handles independent reads and suppresses unknown totals. Test real partial failures, retained healthy sections and retries as well as ordinary empty and filtered-empty states. |
| Functional | Chase transport success, known failure and unconfirmed result | Blocked | Normal drawer sends before logging and retains the draft on explicit failure. The unconfirmed transport guard exists in drawer memory. Verify with an intercepted transport and isolated data, including Hub, Current Reminders, file and enquiry drawer consumers. |
| Functional | Chase-log ownership | Failed | Confirmed source-level guard gap. createCommunicationRecord scopes its property lookup, then uses the supplied linked chase task for the reminder update without scoping that task to the authorised file. No live action or cross-tenant request was attempted. Bind the task to the authorised file and scope before writing, and test mismatched, stale and demo tasks. |
| Functional | Chase-log duplicate prevention after an ambiguous acknowledgement | Failed | Confirmed source-level recovery gap. For successful transport the drawer skips a further send in the same instance. It only remembers a comms write after success is acknowledged. If a log committed before the response was lost, retry may create another record and advance the reminder again. Make the logical logging operation idempotent server-side, including across remounts. Verify commit-then-response-loss and partial multi-chase cases. |
| Accessibility | Snooze quick choices, failed draft, retry and keyboard focus | Verified | Isolated Edge Chromium, dark fixture at 390×844, no signed-in role. All network requests blocked. Mock callback returned false then true. Enter opened the shared popover, Space selected a quick choice with aria-pressed, options measured equal width, the reason persisted through failure and reopening, and Escape restored trigger focus. Retained the earlier matching fixture result. |
| Accessibility | Full matrix | Blocked | Keyboard order throughout the signed-in queue, drawer focus and announcements, named actions, target sizes, touch, assistive technology and contrast remain open. |
| Responsive verification | Actual workspace, rail and top bar | Blocked | Browser parity requires both themes, the canonical viewport matrix and exact container transitions, hidden/collapsed/expanded navigation, browser zoom, long content and safe reduced-motion checks. |
| Design compliance | All eleven disciplines | Outstanding | Typography, colour, spacing, surfaces, iconography and dimensions need actual computed and rendered evidence. Interaction has the isolated snooze check. Content and components have the source checks above. Motion and navigation still need actual page evidence. These source and fixture results cannot verify the whole page. |
| Design compliance | Application-to-Canonical parity and Current round trip | Blocked | The authenticated application and Canonical were not compared with matched data, theme, viewport and state. Route source maintains its separate Current renderer. Shared approved changes are in scope for future parity checks. |
| Visual decision | Property photographs | Excepted | Founder explicitly approved omitting photographs in Future Glass property-group headers. Address identity and navigation remain. Existing EXCEPTIONS.md record retained. This applies only to photographs. |
| Release | First-use and onboarding | Deferred | Separate programme after the standard pages, with applicable Current parity retained as a release obligation. |
| Release | Build and approval | Blocked | Prior targeted TypeScript passed. The prior full run was stopped for resource use and was not repeated here. No clean production build, signed-in route smoke, functional sign-off or release approval is recorded. |
| Applicability | Chart and financial presentation | Not applicable | Reminders contains operational counts and dates without charts or financial metrics. |

## Execution record

- Focused Jest run exited 0 with 111 passing tests from 10 suites in 19.189 seconds. The suites were reminder-snooze-time, reminder-bulk-actions, reminders-engine-batching, reminder-timing-baseline, classify, working-day-conversion, chase-escalation, access-scope-business, access-scope-demo and access-scope.
- Standalone Chromium fixture exited 0 with the keyboard, equal-width, failed-draft, focus-return and mock-retry assertions above. Esbuild loaded the actual SnoozeMenu export and its dependencies. The page intercepted every request.
- The read-only local demo probe found port 3001 listening. The demo returned no HTTP response within 12 seconds. The operational work queue was deliberately left unopened because a signed-in visit can invoke the engine and the available environment was not established as isolated.
- The shared chase findings are source-confirmed implementation failures. No genuine send, tenant-boundary request, or database mutation was attempted. Earlier Hub evidence and approvals were not edited.
- Temporary test and browser processes exited. The listener on port 3001 was retained.

## Reviewed source fingerprints

SHA-256 of the local files checked during verification.
- app/agent/work-queue/page.tsx c5519635fb311ab68284f69f41117d47b78caa78dac519262fa851dfaf0f1206
- app/actions/tasks.ts 9cda4afbc780a0bf5d8ac129d0143ec87a8cbb90d0f7d653a1d17e95d409f004
- app/actions/enquiries.ts d3eb7cfad36ebfbd020f427684fd01b1423e5b3322ad6642a434ec32c7832c92
- app/api/comms/route.ts 074d4c2afec5b411b7aa9521a96f27acc0d65b20ecc5bf635acafc22dbd05f51
- app/api/chase/send-email/route.ts 4a05c855c8b3821a1114648bfe76e3e8bb07d8fd25b0ff4d377079619b1f0bd9
- lib/services/comms.ts 1c27a2b603cda94dfdc6450e0723f08706754bd0bf33ce4a06f30dedaa1f3f90
- lib/services/reminders.ts 827933aa6b18668fd0c68ad13f84b8ef20a79389440768003c80bd8725bbf9fe
- lib/reminders/snooze-time.ts 65ad59b88e578a844c36e2b7236a1aa1f551199be7b5c6972c633f44be4e7753
- components/chase/ChaseDrawer.tsx 94f32863367778eb75732eb129135e08625ffeb1a7f56e286d148fe4cdbee13a
- components/reminders/SnoozeMenu.tsx 9d0b74c0d53820e6a27e7d74af6d3c1b2b1e51309bf31aa3564da9a859e6bab8
- components/reminders/fg/RemindersWorkspace.tsx 8ecd6b847ce5d0310564fb7374d2134a37561d8ef461a6d58a872be78f94d6d0
- components/ui/Popover.tsx 98f97f5d9b1a970009e6cc5e6c481ea11b3c6d26e55577384aac2da6b3e54f01
- app/dev/canonical/discovery.ts 7e2f10015204d1d301849d13388e23bbc1e129cf2a606730730fe4e4017549d5
- app/dev/canonical/RemindersCardSpecimens.tsx e9bf862e3e15f117adc2b0c5bdb20c741b7fab64fcd1c4edab5e8d7df02cfe2e

## Shared chase follow-up

The previous ownership and duplicate-logging findings above are retained as historical evidence. Ellis approved the two shared-service corrections. The acceptance ledger carries those corrected checks forward at the new local review revision. Wider signed-in verification remains outstanding.

| Check | Result | Evidence |
| --- | --- | --- |
| Linked task ownership | Verified with mocks | The shared record writer checks the property, task and its reminder against the same authorised file before any record write. The linked email path validates every supplied group task before transport. Tests cover another property in the same agency, a foreign-tenant task, unauthorised properties and missing sessions. |
| Retry identity and atomic writes | Verified with mocks | Replay returns the existing record. The ID is namespaced by actor, authorised file, task and operation and stored using the immutable outbound record's primary key. One serializable transaction records the chase and advances the reminder. Tests cover lost acknowledgement, initial concurrent requests, retry after serialization conflict, rolled-back advancement and a distinct later chase. The database adapter is mocked, so actual PostgreSQL concurrency is still outstanding. |
| Browser persistence | Verified in fixture | An intercepted Chromium page used the real retry helper. Two tabs shared the pending ID. Delivery state and ID survived closure and reload. A concurrent retry ran once and a subsequent chase received a new ID. The fixture made no external requests. |
| Email workflows | Verified with mocks | A rejected send generated no log or advancement. A successful retry wrote the sent copy and replaying the linked logging action produced one chase record and advanced once. Wrong-file group tasks stopped before the mocked transport. |
| Shared consumers | Source verified | Hub workspace and Attention card, Current and Future Glass Reminders, and the property ChaseButton share ChaseDrawer. Email, WhatsApp and email-app handoff use its shared logging path. The separate enquiry transport remains on its existing path. Reminder batching, access scopes, manual enquiry chase and automated digest guard tests also passed. Signed-in browser walkthroughs remain outstanding. |

The repeat check ran 82 passing tests across nine suites. Targeted TypeScript and Canonical ledger validation passed. Test data and transport were mocked or intercepted. The browser persists a digest, operation ID and delivery state for a matching pending intent. A confirmed success skips a new send on log retry. An unconfirmed provider outcome remains distinct from a confirmed failure. Signed-in and database-backed proof, first-use and onboarding, and the prior release obligations remain open.

### Follow-up source fingerprints
- app/api/comms/route.ts cd2fd64074a558cb35b6e10229b8464068bfed92c726b43bee11b834019fa93f
- app/api/chase/send-email/route.ts 5c6b19d328d00d830d626d59c3f7138776445f37d8e1e96dee4b0094742dfe8d
- lib/services/chase-log.ts dc348f7d6d267ca58c4dd0ff45d9fc408182dc1e8a78ae4636958e6ae7524f6a
- lib/services/comms.ts 9b0ec3a36259ecb67e355c46efabd5dac54140cc42f3c073079e6df145dfacb0
- lib/services/reminders.ts d78d76f82e619cbfbc246ef5613d9552c1d835bc176fb59bad02298a7ed4da71
- components/chase/ChaseDrawer.tsx 16b6762a5300baf718a6154e42745c6dbfd02c0b8ab7f4e52ed2b11e8f1956b0
- lib/reminders/chase-operation.ts aa50a38da41590d10e54552a2a0d36c1226e18691246f18031efec4bee015afb
- __tests__/chase-operation.test.ts 870f4866ca6550df5cc637d7a63a1e1be58f2c7805d536235fbabdaa1723bef8
- __tests__/chase-log-idempotency.test.ts 748d157691106653dc50eb1835ccf69de0003171e00027aa465f3c7b1986e102


## Section count motion and inline step confirmation

Future Glass section badges use a short digit transition when the count changes, including changes to or from zero. The exact count remains available to assistive technology and reduced motion shows it directly. The single-reminder confirmation shares Hub's inline date editor. It defaults to the current UK date, retains the selected date after rejection and only removes the reminder after successful confirmation. Bulk date prompts remain separate and preserve their existing scope.

A disposable Edge fixture passed at 409px for initial focus, failure with the original date retained, successful retry, the final count and reduced motion. The existing Hub diary blocked-confirmation fixture also passed. These checks used synthetic callbacks. A fresh signed-in pass should verify focus and scroll position after the row moves, section and navigation badge agreement after chase, snooze, wake and completion, and the final-item empty states. Earlier signed-in service results remain evidence of their original scope.

## Local verification follow-up · 14 December 2026

When an active reminder leaves Needs your attention, keyboard focus can move to the next visible action in the same section. When the section empties, the header takes focus and the empty message remains visible. The live page reserves space beneath the last card for the floating controls. Action links for missing information and the address hover keep legible text and use an underline to show the link state. The shared Reminders card previews use the same styles.

The signed-in width checks covered 14 widths in light and dark and the Current layout for a seeded agency director. Disposable Postgres checks covered permission boundaries and the saved results of chase, snooze, extend, wake and completion. At 375 px, after snoozing the first visible reminder, focus advanced to the next row and the property and section counts dropped together. After the last one, the section kept focus and displayed the empty message. The displayed reminders were still snoozed after reload, and the last card safely cleared the dock. The final automated contrast sample reported no text below its thresholds. The layout reflowed at 150%, 175% and 200% CSS zoom.

The administrator account used for the browser interaction check has no Reminders navigation badge. Separate database-backed checks verified the badge for a business owner and an assigned-only member before and after snooze or completion. On-screen badge agreement across every action and role, physical touch, screen-reader use, native zoom and performance with production-sized books remain open.
