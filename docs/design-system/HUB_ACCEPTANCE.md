# Hub final correction evidence

Scope is local Future Glass, with the explicitly approved shared Exchange forecast calendar correction affecting the figures in both appearances. The existing Current rendering, remaining data definitions, access rules and communication safeguards remain in scope for signed-in parity verification.

## Approved Exchange forecast correction

- The forecast includes eligible dates from the start of today in Europe/London and retains the existing active-round exchange confirmation exclusion. The override governs both eligibility and allocation. Only a null override allows the automatic date to qualify a sale.
- Each weekly bucket starts at London Monday midnight and ends immediately before the next London Monday. The five-week horizon, working-date prediction, holiday and closure inputs, and fee calculation paths are unchanged.
- Forecast eligibility is composed with the existing viewer scope. The date alternatives previously replaced the scope's top-level alternatives when a viewer's own-file scope used an OR. The corrected query keeps both conditions inside the forecast read. No shared permission helper changed.
- Forecast regression evidence is scoped to the shared service and synthetic Prisma responses in `__tests__/hub-weekly-forecast.test.ts`. Separate historical browser evidence below is limited to the run and variants described.
- The focused Jest run passed 42 cases across forecast dates, Diary preview isolation, Canonical governance, client fees and working hours.
- All six forecast cases also passed with the process timezone set to America/Los_Angeles. The spring and autumn tests verify each side of London Monday midnight, and the tests assert the fee amount and total returned for the sample weeks.
- The disposable Postgres case passed against the real forecast query. It included the same-day file, allocated the overridden file to the following week, and excluded an elapsed override, a confirmed exchange and a file outside own-file scope. The isolated fixtures were created and removed directly in the disposable database. No application mutation handler or communications workflow was called.
- TypeScript passed with `tsc --noEmit --incremental false`.
- Canonical's Chromium fixture suite passed all eleven cases. The forecast test exercised keyboard opening, Escape and focus restoration at 768×720 light, and emulated touch opening and closing at 375×720 dark, with reduced motion enabled. It also checked that a genuine zero retains five-week context and a failed load presents an error. This is renderer evidence; physical touch, assistive technology and live forecast data parity remain open.
- Production build verification remains open. Turbopack failed creating a Windows junction for `pino`, including after the stale build output was moved aside. The Webpack production fallback reached its JavaScript heap limit.
- The isolated Webpack development fallback authenticated the seeded administrator and rendered Current Hub. The appearance control was present in the earlier server response but unavailable to Chromium's accessible UI. The repeat timed out waiting for the control to become available, so the revised signed-in appearance round trip, responsive assertions and Canonical route check remain unverified for this revision. The previous successful run remains recorded below.

## Verification recorded

### Your clients redesign

- The application and Canonical render `ClientPortfolioCard`. Owner, team, zero-fee, many-agency, empty, loading and unavailable specimens use local fixture actions. Replay is provided by the Canonical wrapper.
- Chromium verified the owner and fee-hidden team layouts, proportions and configured brand colour, the Boardwalk logo and initials treatment, missing and partial values, genuine zero, and loading and error states. The renderer was exercised at 320, 375 and 768px in light and dark mode. A motion check retargeted the existing bars and totals on a 12-agency update.
- The focused Jest checks passed for owner and team fee projections, permissions, missing and partial calculations and the shared active, non-demo business scope. Signed-in browser role coverage, navigation and app-to-specimen visual parity remain open.
- The disposable Postgres integration passed for an external owner, a see-all member and an assigned-only member. The owner and see-all member each received two qualifying sales and the actual agency-filtered Files service returned the same two IDs. Completed, demo and foreign-business sales were excluded. The see-all payload omitted fee data. The database check used the existing test-only server marker loader and external service keys were blanked.
- The targeted Your clients Chromium run passed both cases. The later full Canonical rerun timed out during fixture bundling, before reaching any browser assertions.

### Earlier Hub checks

- Canonical focused Jest run: four passed across the governance and Diary preview suites. The synthetic Diary test exercised confirmation, revision, recalculation, completion date and snooze against spies on the live adapter.
- Canonical Chromium fixture run: ten passed. It exercised survey expansion, Diary dismissal/restore and blocked confirmation, Weather editor focus and recovery, and the shared portal in both themes. These results are renderer-scoped.
- In the signed-in Canonical Diary specimen, simulated completion removed the row, a simulated completion-date failure kept the entered date, and the simulated successful save closed the editor. No live server action or communication was invoked.
- The first isolated signed-in run built and started the app on port 3100 with external connections blanked. The historical Hub migration suite skipped all 31 cases because its per-role credentials were unavailable. This run provides startup evidence only.
- Retry controls are shown at the affected card or segment. Their current implementation refreshes the Hub route. Other compositions keep the independent result models.
- A read-only signed-in Hub check on port 3001 rendered Future Glass with the corrected Wins and Service split copy. Keyboard Enter opened the real reminder menu in a portal and focused its first action. Escape closed it and returned focus to More actions. No live workflow action was selected.
- After an initial timeout, signed-in Canonical on port 3001 rendered the Hub acceptance report and discovery link. Components rendered the Your clients specimen. Switching to Fees hidden retained the client rows and removed the fee. Switching to Empty showed the client empty state. The build now uses statically traced Markdown paths.
- The focused isolated signed-in test passed on Chromium using the seeded administrator. It verified Current → Future Glass → Current, rendered Canonical Acceptance while signed in, and confirmed Hub Diary visibility and no document overflow at 320, 375, 390, 640, 768, 1022, 1023, 1024, 1280, 1440, 1600, 1800, 1920 and 2560px in both themes with reduced motion emulated. This check did not measure every card or animation state. The disposable server and database were torn down after the pass.
- Signed-in operational writes, external owner/member permissions, complete app-to-specimen parity, physical touch and assistive technology remain outstanding. No release or visual decision is recorded.

## Outstanding product decisions

- **Attention priority.** Preserve the existing source order for now. A proposed order is items with a recorded escalation or blocked handover first, overdue work by oldest actionable date, work due today, then relists and chain setup without a time-sensitive flag. Unassigned files with a recorded critical or overdue threshold belong in the applicable time bucket. Hold and reminder cards should use their own authoritative urgency. Keep any ordering deterministic with a stable final tie-breaker. Agree which business deadlines should compete before changing ordering.
- **Recent activity continuation.** Hub reads inbound and outbound communication records plus milestone completions. Updates deliberately excludes historical inbound messages and does not include the same outbound set. The existing Updates route therefore cannot promise “View all updates” for this card. A matching scoped destination or separately approved label and intent is needed.

## First-use and account-state inventory

- Current uses a first-sale or claimed-sale entry point for agency users, a first-client or first-sale prompt for external business owners, and assigned-file empty copy for progressors. Future Glass mounts the normal eight-card workspace and role-aware insight variant without the Current body gate. Review first-use action parity before any transfer of the welcome surfaces.
- Payment-block and missing-payment-method prompts remain shared across both appearances under the director and agency gate. In Future Glass they follow the two workspace bands. Verify visibility and priority on a blocked mobile account with actual local fixture evidence.
- Agency and external-owner sender setup prompts remain in the Current-only branch. Agree the appropriate Future Glass location and whether this needs an independent shared composition before changing it.
- The general note action remains conditional on an outsourced account with one identifiable recipient. Verify single versus multiple progressors and internal staff in a safe signed-in account matrix.

Evidence sources: `app/agent/hub/hub-view.tsx`, `lib/services/hub.ts`, `lib/services/agent.ts` and the Canonical Hub composition registry.

### Your clients finishing pass

The application, streamed loading state and Canonical fixtures use the same ClientPortfolioCard. Targeted portfolio and governance tests passed. Chromium rendered the updated owner fixture, including the separate connected-agency and active-agency figures and the partial fee disclosure. The automated browser run timed out, so the complete seven-state visual matrix, signed-in parity, reduced-motion replay and the stored Boardwalk logo remain unverified for this revision. Earlier redesign evidence above is retained separately.

## Final verification review · 10 December 2026

Ellis explicitly approved the Hub appearance and completed Your clients card. The Canonical ledger records visual approval separately from functional acceptance and release. The authority for this review is INDEX.md, the typed discovery and rules indexes, and the complete Component Acceptance Standard.

- Registration verified by source across nine of nine cards: Needs your attention, Today's diary, Weather, Pipeline, Wins, Exchange forecast, Service split, Your clients and Recent activity. Each has an independent gallery fixture and application renderer reference. This is composition coverage. It does not verify every dependency, rule, state or computed visual.
- The focused current-revision Jest rerun passed 24 tests across six suites: forecast, Diary fixture isolation, Your clients, navigation visibility, progression visibility and Canonical governance. The forecast cases cover London calendar-day eligibility, effective override fallback and precedence, and London week allocation across both clock changes. Preserve the earlier disposable Postgres evidence as scoped historical evidence. Owner-only fees and assigned-only restrictions are covered by the service assertions. Signed-in role experiences remain open.
- The supervised database-free Chromium suite reached its deadline during the first fixture test. Its process tree was stopped. This run does not verify the seven Your clients states, browser control states or app-to-specimen parity.
- Unauthenticated development route smoke on the persistent port 3001 returned 200 for the session endpoint, 307 for Hub and Transactions, and 404 for gated Canonical. This measured reachability and unauthenticated responses only.
- Functional parity fails source review for first-use and sender setup. Hub's Current branch renders the role-specific BodyGate and EmailSetupPrompt. Future Glass renders the regular workspace without those entry points. For example, a newly connected external owner with no active sales can see the role-specific next step and, when needed, sender setup on Current but receives the usual card workspace in Future Glass. Proposed decision: preserve equivalent gated Hub entry points in Future Glass or explicitly accept the omission. No implementation was changed.
- Existing scope decisions: the three approved forecasting corrections intentionally affect both modes. Preserve the established Attention ordering and Recent activity destination behaviour. These scope decisions do not count as accepted-exception or verified rows in the final page score.
- Signed-in operational writes, comparison against Current, role-by-role parity, real zoom and all responsive combinations, both-theme interaction coverage, manual accessibility and physical touch, and affected-page end-to-end coverage remain open. A route response or passing service test cannot substitute for them.

- Recursive registration fails source review. All 18 dependencies currently declared by the nine cards resolve, but Your clients also renders ContactAvatar, StackedBar and Skeleton. Its discovery record does not declare or independently register those controls. Proposed change: register their existing implementations and connect the dependency edges without changing card rendering. Confirm rendered variants as a separate check.
- The current TypeScript run reached its supervision deadline and was stopped. The earlier successful run remains historical. Current TypeScript is outstanding.

### Discipline evidence boundaries

| Discipline | Current evidence and remaining check |
| --- | --- |
| Typography and hierarchy | Shared numerical renderer and portfolio money formatter traced. Rendered roles, wrapping and tabular alignment across cards remain open. |
| Colour and semantic states | Configured agency share colour and status sources traced. Computed and composited contrast in both themes and transient states remains open. |
| Spacing and alignment | The same application card renderers are registered. Gutter, row and overlay measurements at matching container widths remain open. |
| Surfaces, borders and elevation | Forecast and reminder portal dependencies resolve. Composited material, elevation and clipping checks in both themes remain open. |
| Iconography | Fixture and application share renderers. Complete icon sizing, meaning and accessible naming evidence remains open. |
| Dimensions and responsiveness | Prior viewport evidence retained. Current viewport, container, zoom and text-size matrix remains open. |
| Interaction and accessibility | Fixture teardown succeeded. Focus order, names and announcements, targets, physical touch and assistive technology remain open. |
| Content and component governance | Nine composition registrations verified. First-use parity and the declared dependency graph have the failures above. |
| Components and controls | All 18 declared dependency IDs resolve. Runtime variant, state and override checks remain open. |
| Motion and micro-interactions | Reused number and bar motion paths traced. Current interruption, choreography and reduced-motion browser evidence remains open. |
| Navigation and application shell | All/Mine action, resolver and role unit coverage passed. Persisted scope across signed-in page data and badges, mobile, rail states and zoom remain open. |

The current page ledger computes 1 verified, 2 failed, 57 outstanding, 0 not applicable and 0 accepted exceptions from 60 scored requirements. Canonical displays 1% (the floor of 1/60). The three decision rows are excluded. There is no final functional acceptance or release decision.

The current isolated-output Turbopack production build reached its 110-second deadline during optimisation and its process tree was stopped. It produced no compile verdict. It used loopback-only database URLs and skipped the deployment hook. Production start and signed-in smoke remain outstanding.

## Decisions after the final Hub audit

Ellis formally approved the standard Hub visual design and layout. The previously approved Your clients card is included. First-use, onboarding and sender setup are deferred to their own programme after the standard pages. Full parity with Current remains applicable and release-blocking. The historical parity finding remains above. The current ledger uses the existing outstanding status with the deferral and its release obligation stated explicitly.

The approved Your clients dependency registrations are complete. ContactAvatar, StackedBar and Skeleton resolve to existing exports and are declared on the card. No renderer or application behaviour changed. This closes the card-level registration gap. It does not establish recursive registration or rendered acceptance across the whole Hub.

## Acceptance scoring audit

The current score is the percentage of fully verified page requirements in PAGE_REVIEWS.hub. One of 60 scored requirements qualified. Decision rows are excluded and Canonical floors the displayed percentage. SPECIMEN_REVIEWS, historical Align evidence and narrower automated results are available separately but do not feed this numerator. The 24 passing tests are assertions across six suites, not 24 independent top-level acceptance requirements. As examples, forecast service rules and real local database filter results do not cover every authorised workflow, and a Diary preview-isolation test does not verify live Diary operations.

The ledger stores prior evidence, but pageCompletion only scores the current review and only slots one record per requirement. reviewErrors requires the subject and revision to match, and one malformed record invalidates the entire review for scoring. There is no automatic invalidation based on Git changes and no built-in evidence carry-forward based on unchanged dependencies. A new revision therefore relies on manually reattesting evidence. A shell change can invalidate full-page responsive measurements without invalidating an independent forecast calculation. Evidence without enough provenance to prove its current scope should stay historical until rechecked.

The current percentage is a strict closure count. It cannot tell the reader where the work stands. Keep visual approval, Canonical coverage, functional verification, rendered design compliance, responsive verification, accessibility and release readiness separate. Use explicit scoped checks beneath stable requirements, with outcome, artifact, fixture, environment and affected source and dependency references. Carry a passing check forward only after impact review proves its contract and applicable environment are unchanged. Show prior passes awaiting revalidation and show deferred obligations separately from untested work. Roll up a parent only when all mandatory child checks are satisfied. Accepted exceptions do not count as passes and deferrals stay in scope.

Run fast source and service checks, narrow composition or interaction browser checks, isolated DB and signed-in smoke, and clean build and manual matrices as separate stages. Keep case results when another test or stage times out. Record the stage and last observed step so an infrastructure deadline is distinguishable from a failing assertion. Isolate the reusable fixture build from each browser case, preserve independent artifacts, supervise one temporary process tree at a time, and clean it up at the deadline. Run the full signed-in matrix and clean production build as release gates. Pilot this breakdown on Hub before applying it to another page. No scoring code was changed.

## Hub scoped evidence pilot

The pilot is shown in the Hub section of Canonical Acceptance. The existing page checklist, decision records and historical evidence are still shown. No scoring method changed for another page. The pilot has 98 scoped checks, including all 60 mandatory non-decision requirements, a rendered comparison for each of nine cards and one signed-in check for each supported viewport and shell boundary. A narrow result does not close the remaining page-wide requirement.

The new service/safety stage passed 21 of 21 cases across five Jest suites: forecast, Diary preview, client portfolio, visibility preference and progression visibility. The new single-worker Chromium stage selected nine fixture scenarios but reached its 80-second deadline without completing a case. The worker tree was terminated. This leaves the browser stage blocked, with no negative product assertions established by that run. Previously successful isolated browser and database evidence remains available in the historical sections above. Browser and database results without sufficient current revision or environment provenance have not been promoted to current passes. The approved visual decision is carried forward independently.

Seven functional scenarios and two Canonical coverage checks have current evidence. Scoped source fingerprints allow those results to survive unrelated changes and mark them for revalidation when a declared dependency changes or cannot be read. This is a deliberately curated dependency list for this pilot, not a complete automatic dependency graph. Every evidence record is validated independently. The pilot reports no verified rendered design, responsive or accessibility checks for the current revision. The mandatory release obligations remain signed-in role and operational parity, the rendered and accessible matrix, a clean production build and signed-in smoke, and the deferred first-use programme.

Pilot governance verification passed seven tests across the pilot and existing governance suites. The final inventory reported 98 checks with no malformed or stale evidence records. After the browser workers exited, the original port 3001 listener was still present. Read-only HTTP probes timed out, so signed-in rendering of the Canonical pilot has not been verified. The existing server was left running.


## Future Glass triage parity inventory

The historical nine-composition inventory remains the evidence for its earlier revision. The gallery now includes five separate triage compositions using their application renderers. Previous visual approval does not cover the five new variants or the modified Attention and Pipeline controls.

| Current composition | Future Glass path | Parity to verify |
| --- | --- | --- |
| Files at risk | Standalone triage card | Scoped stalled-sale IDs, exclusions, property link, dismissal and reappearance |
| Bookings to confirm | Surveys tab in Needs your attention | Same collection, every row accessible, survey and valuation actions |
| Mortgage offers expiring | Standalone triage card | Buyer and seller-onward expiry context, scoped IDs, dismissal and changed offer date |
| Needs filing | Standalone personal triage card | Personal inbox on both visibility settings, single and grouped filing and dismissals, partial rejection |
| Files to review | Standalone triage card and Reviews link | Due manual and hold IDs, owner filtering, completion, reschedule, resume, extend, withdraw |
| Gone quiet / Worth a nudge | Standalone triage card | Agency, external and TSP signal policy, duplicate exclusions, dismissals |
| Enquiries need a nudge | Enquiries tab | In-place expansion, recipient-side fallback, chase and resulting refresh |
| Exchange dates passed | Reminders tab | Date context, snooze, both-parties confirmation, recalibration readiness |
| Needs your attention | Reminders tab | Reminder, assignment, relist and chain actions. Compare capped disclosure destinations |
| Diary | Today's diary | Confirmation, date changes, working constraints and per-day snooze |
| Pipeline stages and health | Pipeline | Totals, stage links, Coming up links, stage-specific property drill-in comparison |
| Wins and forecast | Independent Wins and Exchange forecast cards | Same authoritative inputs, financial gating and date windows |
| Your clients / Service split | Separate account-specific cards | Applicable viewer visibility, owner-only amounts and existing approved differences |
| Activity ribbon | Recent activity | Row coverage, original milestone anchor and navigation |
| Payment banners | Shared account-state banners | Original gates in both appearances |
| First-sale hero, onboarding empty states and sender setup | Deferred first-use programme | Historical approval does not discharge this obligation |

Source reconciliation reuses the Current triage service calls, exclusions, session scope and actions. The Future Glass branch has its own collapse, loading and retry presentation. These findings are source evidence. Signed-in role comparisons, action results, dark/light and responsive acceptance remain outstanding. Compare explicit record IDs and counts against isolated fixtures for directors, assigned-only and see-all negotiators, self-managed users, external owners and both team scopes, and TSP staff before acceptance.

Further decision required: Current Pipeline stage tiles can display a sample property and a stage-specific collection. Future Glass shows stage summaries and most stage tiles open the general Files destination. Review the intended stage drill-in separately before changing it. The existing shared dismissal action's transaction-level authorisation should also be reviewed separately before changing permissions.

Verification for the restoration working tree: TypeScript passed, and six focused Jest suites passed 25 cases covering registry integrity, acceptance evidence, preview isolation, forecast and visibility. In isolated Edge, the five real Canonical card renderers passed collapse, in-place disclosure, unavailable recovery and simulated dismissal at light 1280px and dark 390px with reduced motion. The fixture blocked network requests and stubbed every imported server action to throw if called. This is fixture evidence, separate from signed-in Current comparison, complete operational action coverage and visual approval.

The same isolated runs also exercised filing a selected email, completing a manual review and dismissing a risk row in both themes. No network request or live action was used. The local signed-in session endpoint on port 3001 refused the connection, so this did not yield evidence of record IDs or counts across actual account scopes.


## Approved Operational checks migration and mortgage conflicts

Ellis approved the five layouts and combined section for Future Glass Hub. The app and Canonical now import the same operational section and queue renderer. Canonical passes fixture data and simulated callbacks. Production passes the existing scoped Hub reads and action handlers. The former Future Glass triage variants have been removed. Current retains its separate triage presentation and action entry points.

Mortgage warnings compare the existing effective expected exchange date (manual override when present, automatic estimate otherwise) and offer expiry as UK calendar days. Confirmed expiry before the expected exchange day is a conflict. Estimated expiry before that day is a potential conflict. No warning is derived for a missing date or same-day expiry, and there is no assurance of mortgage validity through completion. The existing offer signature and expiry service govern eligibility, suppression and reappearance after renewal.

TypeScript passed. Four targeted Jest suites passed 18 checks covering mortgage conflict boundaries, discovery integrity and existing scope contracts. This is independent of approval and signed-in parity.

Pre-cutover evidence remains open for signed-in record IDs and counts across agency and progression roles and All/My sales, tenant and action boundaries, full browser zoom and touch matrix, scoped recovery with real reads, isolated end-to-end filing and review mutations, production build/package-size smoke, and Current appearance and behaviour round trip. The initial local checks hit a database connection-pool timeout. The service then recovered. The signed-out Hub returned the expected 307, and the existing signed-in account rendered Needs your attention, Operational checks and Pipeline in that order. The operational section displayed No follow-up needed for all five available categories in that account. This is one signed-in all-clear observation, without a live mutation. Existing deferred first-use obligations remain applicable. The shared dismissal authorisation question remains a separate release check.

The shared live adapter passed isolated Edge checks at light 1280px and dark 390px using stubbed server actions and blocked network access. The runs confirmed the two conflict labels, conditional composition, dismissal using the exact mortgage offer signature, filing retry limited to the failed email, and retry calling refresh. The record/action matrix for other actual accounts and populated signed-in queues remains open.


## Hub interaction and layout sign-off pass

When a row resolves in Needs your attention, keep the current arrangement while the user is still in the card. Move keyboard focus to the next visible action when the original control has gone, or to the card title when the queue is empty. Diary and Operational checks use the same focus recovery. Individual Operational checks now open their own existing card from the summary. Partial filing updates both the remaining email IDs and the summary count. Survey and valuation confirmation keeps the selected date and checkbox on failure and disables repeat submission while saving.

The single-worker Edge fixture suite recorded 15 passes on the first run. It found an early layout unlock after row removal and an outdated dot-count assertion after Unassigned was added. The targeted rerun passed four checks, covering focus and layout stability after resolving a row, retained booking input on failure, opening an unavailable check directly with responsive Pipeline placement, and persistent tab indicators. These checks use synthetic callbacks. They do not establish signed-in role or mutation coverage, browser zoom, physical touch, screen-reader coverage or performance on representative data. Existing first-use deferrals still apply.


Additional Edge checks passed for keyboard selection and retained assignment on rejection, keyboard access to the final row with a fully cleared scroll fade, and grouped email filing updating both summary and card counts before retrying the remaining email. The filing check found a mixed thread-count versus email-count display. Both views now use the same email count.

The disposable PostgreSQL harness compiled and started the production-mode app, then passed both signed-in Hub tests. These cover the authorised cutover account and an agency director on Current, no document overflow at 14 viewport widths in light and dark for the cutover account, and forecast same-day, override and excluded-case fixtures. The production-mode build used the harness configuration that skips TypeScript validation and was taken before the final shared filing-count correction. The test web server and database stopped and the development server remained on port 3001.

Build trace inspection reported 42.3 MiB across 611 entries for Hub and 478.8 MiB across 6,852 entries for Canonical, with eight Canonical trace entries unavailable for measurement. These are sums of the files resolved from the local Next trace, not Vercel function artifact sizes. Turbopack warned that the dynamic file reads in Canonical evidence reconciliation can trace the project broadly. Actual deployment packaging remains a release check.


Focused Jest verification recorded 27 passes from 28 checks. The Canonical governance check still flags the existing Auth input gallery entry without a matching discovery record. Other passing service and evidence results remain valid on their own scope. The standalone TypeScript run stopped at a 90-second stage budget before returning a verdict. Final release evidence still requires a type-checked build and its actual hosting package, the remaining signed-in roles and mutation paths, browser zoom and navigation variants, physical touch and screen-reader verification, and performance measurements on representative data.

## Local verification follow-up · 14 December 2026

The Auth input has a Canonical registration, and the two independent Reminders card records point to the workspace that renders them. Canonical now reads a fixed set of evidence files. Its local Next.js trace fell from 478.8 MiB across 6,852 entries to 43.9 MiB across 662 entries, with all traced files present. This measures the local build output. The hosting package remains untested.

The isolated production build succeeded after the filing correction, and the separate TypeScript check completed successfully. The focused Jest run passed 38 checks in nine suites. The Edge fixtures passed 19 checks across Hub, Weather and Reminders, including forecast keyboard and touch emulation, diary confirmation, queue focus and scrolling, and partial filing retries. The signed-in Hub checks covered 14 widths in both themes, expanded and collapsed navigation, and 150% and 200% CSS zoom with the Future Glass shell enabled, as well as the Current layout for the agency director. The forecast cases used disposable Postgres.

Full interactive coverage across every role, physical touch and screen readers, native browser zoom, and performance with production-sized data remain open.
