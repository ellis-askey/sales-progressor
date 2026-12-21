# Clients acceptance • open

## Architecture revision • awaiting visual review

See [the capability map and evidence scope](CLIENTS_ARCHITECTURE.md). Retain functional evidence for unchanged services. Treat earlier visual, responsive and navigation results for the revised Clients pages as historical only. Validate the five destinations, aliases, report isolation, business settings draft retention, fee summary and scoped invoice access before sign-off. The programme register below records the earlier implementation.

Baseline 3a7ea744, 16 December 2026. Signed-in local Edge and isolated PostgreSQL. Baseline evidence in Clients-audit.html sections 2–8 (48 captures, owner, independent, managed, non-owner, light/dark, 320–1920). No approval, migration or release. Recheck each branch and both appearances. The 73 grouped source rows below preserve supplied IDs, including cross references. No invented rows to reach the claimed 110.

|Finding|Source|Baseline|Required check|Baseline acceptance|
|---|---|---|---|---|
| CL-1 P1|docs/design-system, acceptance-ledger|Source. Missing programme is a release blocker, not a measured customer outage.|Register before changes. Verify evidence per dependency. | not_verified |
| CL-2 P2|discovery.ts 47–57|Source. Parent entries exist, dependency descriptions incomplete.|Trace each §08 branch to fixture and route. | not_verified |
| PA-01 P2|progression-clients action 845–862|Source. Pending and provision checks missing.|Apply §02 eligibility tests before approval. | not_verified |
| PA-02 P2|same 899–910|Source. Broader write authority than intended, caller unknown.|Restrict or retire after usage review, test isolated scopes. | not_verified |
| F4 P2|AgencySales 79–87, BusinessSalesActions 43,78|Rendered contradiction confirmed. Add card is actionable.|Use a single prerequisite. Compare gate on and off. | not_verified |
| F1 P2|FeeEngine 88–101, AgencyPricing 51–80|Qualified. Current default commit source only. Glass also autosaves same-model edits.|Separate draft and saved terms, reload every model. | not_verified |
| F6 P2|progression-clients service 1000, business-client-invoice 87|Rendered discrepancy confirmed and expanded by RA-01.|Verify both bases and rate history in pence. | not_verified |
| F3 P3|AgencyWorkspace 337, ClientOverview 37|Current source. Missing rate blocked late.|Only align eligibility if approved. Test direct creation. | not_verified |
| F5 P3|BusinessSalesActions 78–84|Glass banner confirmed. Different presentation alone is not a defect.|Ensure identical blocking and actionable remedy in each path. | not_verified |
| BR-05 P3|BrandConnections 215–216|Source. Approval state appears demo-only.|Require provider evidence before showing it. Stub return codes. | not_verified |
| BR-07 P3|BrandConnections 215|Source. Stale connection can mask failure.|Retain connection plus error, test denied reconnect. | not_verified |
| PA-08 P4|FutureAgency 214–215|Qualified. Copy guarded, resend differs. Independent pending UI not reproduced.|Align affordances with server. Check both operations. | not_verified |
| CLI-07 P4|FutureClients 236–239|Source. Dismissal may expose an existing form, no explicit reopen.|Name action by outcome and verify first-use and populated flows. | not_verified |
| F7 P4|service 989, client-invoice-send 24|Source. Boundary risk, no measured misplaced sale.|Use §02 month fixtures. | not_verified |
| CLI-21 P4|useAddClientForm 63|Current source. Zero may become absent. Editor supports free rates.|Decide where zero is valid before sharing rules. Test blank and zero separately. | not_verified |
| CLI-22 P4|ClientsEmptyState 166|Current image fallback risk only.|Freeze cosmetic work. Test missing asset if touched. | not_verified |
| AGW-08 P4|AgencyWorkspace 60–67|Current uses local tabs. Glass back navigation worked.|Defer unless routing is required. Test refresh and history. | not_verified |
| CLI-01 P2|FutureClients 218–229,273,283|Rendered settings uses local page notice. Other outcomes source.|Use §04 shell lifecycle for discrete actions. | not_verified |
| CLI-02 P2|FutureClients 233,277–284|Challenged. Confirmed save closes, 503 remains visible inside.|Keep recovery. Test status after close and return focus. | not_verified |
| BR-01 P2|BrandConnections 42–50,106,142,179,217|Source. Local reports for discrete outcomes.|Mock verify and disconnect, require one confirmation. | not_verified |
| BR-02 P2|EmailSignatureCard 131–141,202–208|Mixed. Local mode saving seen, image and test paths source.|Separate autosave from explicit actions and test each. | not_verified |
| PA-10 P2|FutureAgency 144–161,196|Source risk. Page alert can be remote from active overlay.|Force denial with overlay open, verify reachable recovery. | not_verified |
| FE-MAT-1 P2|FeeEngine 79–96, AgencyPricing 87|Qualified. Quiet autosave status is useful.|Use island on discrete commits, test no typing noise. | not_verified |
| FE-MAT-2 P2|ClientsWorkspace 475–482|Current silent confirmation source only.|Record functional gap, retest on approved change. | not_verified |
| CLI-03 P3|FutureClients 205–217|Pending absent from add island by source. Button busy is valid.|Test slow submit. Use one pending item only where needed. | not_verified |
| F10 P3|AgencyInvoice 92–100|Confirmation seen, delivery outcomes source.|Test simulated send and download separately. | not_verified |
| F12 P3|AgencyPricing 87,117–118|Overlaps FE-MAT-1. Local Saved observed.|One correction. Test explicit success and failed retry. | not_verified |
| FE-MAT-3 P3|BusinessTeamView 108–123, InvoiceScheduleForm 21–31|Optimistic state does not prove premature success.|Distinguish pending, reject on server and assert rollback. | not_verified |
| FE-MAT-4 P3|BringInSaleDrawer 53, ClientInboundSection 96|Source. Validation toast risk, latter legacy.|Tie errors to field and verify keyboard movement. | not_verified |
| CLI-06 P3|FutureClients 211–214|Two calls in source. Stacked overflow not reproduced.|Single outcome. Simulate partial failure. | not_verified |
| FE-MAT-5 P4|AgencyWorkspace, ClientPeople, BusinessTeamView, AgencyRoster, FutureClients|Wording varies across invite actions.|Distinguish invited and resent. Check actual delivery state. | not_verified |
| CL-3 / CL-4 P2|BusinessSalesActions 100–106|Shared billing styles include heavy weights and hover underline. Exact computed cascade open.|Inspect actual gated control before scoped Glass change. Verify focus and Current parity. | not_verified |
| AGW-01 P2|FutureAgency 116,192, FileTabsChrome 134|Duplicate destinations visible. Removing requested tabs would reduce discoverability.|Retain primary page navigation. Test rail and compact modes. | not_verified |
| AGW-02 P3|agency page 38,48–66|Route requests observed. Exact query count and cost unmeasured.|Trace warm switches and invalidation before optimising. | not_verified |
| AGW-03 P3|FutureGlassShell 159–161|Agency crumb lacks active destination.|Add orientation where space permits. Check return and long names. | not_verified |
| BR-03 P3|discovery 50–53|Branding dependencies understated.|Trace all four branches with actual controls. | not_verified |
| BR-04 P3|EmailStudio 258, EmailBrandingStudio 488|Custom picker confirmed. Equivalence to shared picker unproved.|Reuse common input semantics, preserve gradient editing. Test keyboard and colour round-trip. | not_verified |
| CL-5 P3|BringInSaleDrawer 143, AddCardGateModal 260|Distinct overlay chrome observed.|Adapt Glass frame only after focus and provider return tests. | not_verified |
| PA-07 P3|AgencyRoster 3,11, FutureAgency 19|Dev-path imports do not prove disposable code.|Document owners or promote shared controls. Test production consumers. | not_verified |
| PA-03 / PA-04 P3|ClientPeople 94–96,52–58,124|Current confirm and avatar divergence.|Freeze. Check destructive confirmation and identity on future migration. | not_verified |
| PA-05 P3|team/page 28, BusinessTeamView|Rendered shell discontinuity confirmed.|Scope a Glass route separately. Test seat terms, role and return. | not_verified |
| CLI-15 P3|ClientForm, ClientsEmptyState 96, ClientsWorkspace 338|Separate markup, some shared hooks.|Align validation contracts. Test add and connect without Current restyle. | not_verified |
| F15 P3|FeeEngine, ClientOverview, AgencyWorkspace, BusinessInvoicesLedger|Legacy numerals do not establish a Glass leak.|Freeze. Check computed styles only on shared surfaces. | not_verified |
| CLI-13 P3|FutureClients 234, shell-feedback 106|Multiple live regions confirmed. Double speech unproved.|One announcement owner. Verify using assistive technology. | not_verified |
| AGW-06 P3|FutureAgency 116 and rail|Visual duplication confirmed. AT impact open.|Label landmarks and test arrow and tab order. | not_verified |
| CLI-05 P3|clients/page 34, FutureClients 162|First fallback source mismatch. Exact jump open.|Compare delayed first and returning visits. | not_verified |
| BR-06 P3|BrandConnections 134, DomainAuthFlow 71–94|Setup reached. Records still unverified.|Add safe records and recovery fixtures per RA-03. | not_verified |
| CLI-14 P3|ClientsWorkspace 277,290|Current hidden statistics source only.|Confirm actual loss before approving functional change. | not_verified |
| AGW-07 P3|future-agency.css 17–24,45|Crowding prediction weakened by measured reflow.|Check cross-row travel and keyboard at thresholds. | not_verified |
| CL-9 P3|AgencySpecimen 73, ClientsSpecimen 61|Demo bypass confirmed by source. Signed-in samples now supplement it.|Add repeatable isolated route checks before sign-off. | not_verified |
| AGW-05 P4|AgencyMeshMark 67|Canvas weight 800 is an identity mark.|Document exception or test legibility at canonical weight. | not_verified |
| PA-06 P4|BusinessTeamView 199–207,350|Different team avatars observed.|Unify on Glass migration only. Test owner and colleague roles. | not_verified |
| F16 P4|agency-sales.css 17–25|Dark band intentional, tokens unresolved.|Scope statement tokens. Test contrast and relative prominence. | not_verified |
| CLI-09 P4|FutureClients 70–80|All exchanged can correctly leave zero expected. Meaning unclear.|Show remaining count, test free rate and all exchanged. | not_verified |
| F14 P4|FutureAgency 209|Non-owner denied. Restricted specimen not proved live.|Label simulation. Do not invent new access. | not_verified |
| CLI-11 P4|ClientsEmptyState 52–64|Labelled examples support first-use comprehension.|Keep distinct from real records. Verify label on phone. | not_verified |
| CLI-08 P4|future-clients.css 136|Blanket reduced rule risk. Cannot explain agency row motion by itself.|Scope by consumer. Test initial and changed preference. | not_verified |
| AGW-04 P4|FutureAgency 197–226|Mounted Overview can preserve drafts. Asymmetry alone insufficient.|Retain state. Check back and interrupted transitions. | not_verified |
| CLI-10 P4|FutureClients 77,131–137|Defensive branches may be unreachable.|Trace nullability before removal. Test incomplete records. | not_verified |
| CLI-16 P4|ClientsEmptyState 83–87|Current ARIA relationships source risk.|Defer presentation. Test keyboard and panel names if changed. | not_verified |
| CLI-17 P4|ClientsWorkspace 97–130|Current custom hover.|Freeze. Recheck keyboard on shared changes. | not_verified |
| DQ-14 / DQ-15 P4|SenderDomainSection 522, ClientInboundSection 293, EmailBrandingStudio 394,440|Legacy styling observations.|Exclude from Glass defect count. Verify correct renderer. | not_verified |
| PA-11 P4|AgencyWorkspace 470, BusinessTeamView 350|Legacy weights.|Freeze. Test scope of later CSS. | not_verified |
| CLI-19 P4|ConnectionRequestCard 36|Legacy pending ellipsis. Glass reach not established.|Trace caller before change. Check both busy actions. | not_verified |
| PA-09 P4|AgencyRoster 111,115|Role is displayed, ownership of edits unclear.|Confirm agency ownership. Do not expand rights. | not_verified |
| CLI-23 P4|future-clients.css 62,102|Status text exists. Composite contrast open.|Measure actual backgrounds across themes. | not_verified |
| F17 P4|agency-sales.css 57, AgencySales 92|Hidden matching count updated. Speech unknown.|Test search announcements and visible count. | not_verified |
| AGW-10 P4|Agency route tests|No repeatable signed-in suite supplied.|Automate tab history, agency switch and stale drafts. | not_verified |
| AGW-09 P4|AgencyBrand 18–19|Local nested state except callback handling.|Only add deep links if needed. Preserve callback return. | not_verified |
| FB-09 / FB-10|EmailBrandingStudio 171 and preview|Cross-references. Local save and logo loading gaps.|Test delayed logo decode and explicit save independently. | not_verified |
| BR-08 / F13|AgencyPricing, BringInSaleDrawer 68|Cross-references for local pricing and import toast.|Use §04 tests. | not_verified |
| F8 / F9 / F19|AgencySales, AgencyInvoice, invoice action|Retain missing versus zero, send guard and filtered empty. Delivery untested.|Regression check with fake send, missing price and empty query. | not_verified |
| MF-11 / RESP-22|MailFrame and 780px pane swap|Source loading strength and partial focus evidence.|Test slow images and editor return across boundary. | not_verified |

|Rendered ID|Baseline evidence|Requirement|
|---|---|---|
|RA-01|feeBefore, priceDone, feeAfter|Assignment snapshot and immutable issued amounts|
|RA-02|pending, invite|Provider acceptance and retry|
|RA-03|domain|DNS and instruction failures|
|RA-04|salesLoading, sales|Keep active content and identity|
|RA-05|saveEnd|One announcement|
|RA-06|first|Consistent totals|
|RA-07|History → All changed preference|No row movement|
|RA-08|bandRemoved|Return focus|

## Pass 0
All requirements not_verified. Discovery owns real renderer and fixture references. The agency shell owns AgencyPricing, AgencySetup, AgencyRoster, AgencyBrand (BrandStudio, EmailStudio, EmailBrandingStudio, SenderStudio, DomainAuthFlow, RepliesStudio, EmailSignatureCard and MailFrame), AgencySales, AgencyInvoice and BusinessSalesActions (BringInSaleDrawer, AddCardGateModal). FutureClients owns ClientForm, example portfolio and agency cards. Keep gradient stop editing in the studio because a single colour picker cannot edit multiple stops. Shared controls and feedback are also consumed by Hub, Completions, Enquiries and Reminders. Protect billing, account branding, file creation and Team consumers in Current. Require signed-in parity, motion, input, error, widths, both themes and owner approval independently.

Pass 1 in progress • RA-01, F6, F7. Database assignment trigger covers all writers. Use clients-reconciliation.sql with a scoped business ID. Unknown historical agreements must be matched against contemporaneous signed terms, with an authorised, logged correction process. No inferred backfill.

Pass 1 • issued ledger reads and immutable amount updates, explicit model confirmation and owner guards implemented. Verification pending.

Pass 2 • invitation guards and partial handoff warnings, DNS recovery, consent return and stale connection visibility implemented. No external providers invoked.

Pass 2 • saleEligibility combines the existing plan gate with price, relationship and migration context. Global entry already resolves the plan and membership. Retain all action-side checks.

Pass 3 • shared island adapter and delayed pending for fee, invoice and agency operations. GlassDrawer branches selected for sale import and card gate. Dialog recovery retained.

Pass 3 • business setting adapters, team seat confirmation, signature and branding island paths added. Existing account shell retained for business navigation.

Pass 4 • agency destinations use same-route History API, preserve visited Sales and Branding panes. Live motion preference for Sales. First-use shell selects the first-use skeleton. Pass 5 • established commercial summary and recent sales, exact fees, compact statement, count and portfolio refinements.

Pass 5 • clients-team, agency-sales and agency-sales-compact use simulated adapters for team, business identity, plan prerequisites and unresolved fees.

Controlled colour editing now shares the swatch while keeping account writes separate from agency drafts. Gradient stops remain in the studio.

Pass 6 • durable handoff outcomes shared with Team, optional initial fee and incomplete Current pricing validation aligned.

Pass 6 • [Disposition register and verification evidence](CLIENTS_COMPLETION.md). Approval open.

Follow-up • staging reinstalls assignment capture after schema push. Both paths verify the trigger before build.

Follow-up • shared production tabs, lens, switch, empty states and style sources promoted with forwarding exports. The controlled agency swatch never saves account preferences. Sender DNS simulations run without registrar lookup or instruction mail. PostgreSQL race, transfer and decoder checks recorded in completion report.

## Final local evidence • 16 December 2026

The [updated 81-group register](CLIENTS_COMPLETION.md) supersedes earlier verification notes. See [release gates and recovery](CLIENTS_RECONCILIATION.md). Isolated Edge, disposable PostgreSQL, independent PDF text comparison, simulated provider failures, 128 targeted tests and no-emit TypeScript checked. No visual sign-off, permission to inspect real financial data, or release approval. Manual evidence remains not_verified.

## Removed clients drawer — review pending

The Agencies toolbar and drawer supersede the collapsible card. Check zero and removed-only portfolios, retained sales scoped to the same business, no synthetic dates in live rows, permission boundaries, search and focus restoration. Verify cancellation, pending and failed requests, retry, concurrent reinstatement, final empty state and one confirmed acknowledgement. Check the refreshed portfolio and follow-up in both themes, including short screens and reduced motion. Simulated actions do not constitute live acceptance.

## Agency identity and navigation — review pending

Check one travelling control at 680px and above, two rows from 390px through 679px and the compact destination menu below 390px. Test either side of each threshold, long names, both themes and reduced motion. Confirm stable logo and contact, keyboard return, editable pending managed names, unchanged and rejected drafts, retained destination drafts, shell breadcrumbs, deep links and browser history. Verify that independent and removed agencies have no rename action. Simulated saves are not live mutation evidence.

## Agency setup — review pending

Review [Agency setup](/dev/canonical#agency-setup), [Studio colour picker](/dev/canonical#studio-colour-picker) and [Brand email sample](/dev/canonical#agency-brand-sample). Check managed, independent, partial, restricted, missing contact and failed image states. Confirm invitation expiry comes from the recorded link, submission leaves setup pending, retry preserves drafts, logo changes save directly and colour changes require explicit confirmation. Check keyboard, reduced motion, narrow and wide layouts in both themes. Preview links must be inert. Simulated outcomes do not verify delivery or persistence.

## First sale — review pending

The agency-launch identity now covers commercial readiness. The old client-checkpoints graphic is retired. Review agency-first-pair and client-sale-pathways separately. Verify no pricing suggestions unlock actions before confirmation, retry retains drafts, valid zero and every pricing model, paused-plan owner recovery, closed migration window, removed and historical relationships, keyboard focus, touch, reduced motion, narrow containers and both themes. Canonical uses simulated actions. Live sale creation, billing and cutover remain outside this evidence.

## Exchange performance — review pending

The agency-exchange and client-duration anchors now cover the all-time benchmark and client-outcomes covers the two rates. Check a shared zero origin with no minimum width or cap, actual and target lengths proportional to the rounded average and 84 days across target crossings. Confirm missing dates, a valid zero, partial date coverage and empty denominators stay distinct. Verify counts against all non-draft sales, independently recorded withdrawals, refresh without replay, recovery, reduced motion and narrow layouts in both themes. The duration sample comes from exchangeDays.length. The source uses file creation to recorded exchange, rounds elapsed 24-hour days per file and then rounds the mean. No calendar or reporting definitions changed.

## Agency status and recent property rows — review pending

Compare agency-status and agency-recent independently and in agency-sales-overview. Reconcile mutually exclusive salePill counts to all visible recorded sales and each unrounded width to count / total. Check history, tiny shares, single-status navigation and the exchange explanation. Verify the latest five in descending file creation order, missing addresses, photo fallback, file return links, unfiltered View sales and keyboard navigation. Review loading, refresh, restricted and retry fixtures at narrow and wide widths in both themes with reduced motion. Synthetic navigation does not certify tenant access or real file routes.

## Agency contribution and account access — review pending

Check agency-contribution for all-time exchange fees and current active unexchanged fees separately, partial known amounts, missing counts, true zero, historical only and new pricing navigation. Verify restricted omission and no historical repricing. The agency-pending anchor now reviews AccountAccess inside AgencySetup. Check expiry, independent management, resend failure and retry, connected and missing contact. Compare agency-sales-overview before and after genuine setup. Resending a link and visiting Access must leave the account pending. No separate pending banner belongs in Overview. Verify light and dark layouts, keyboard and reduced motion using synthetic actions.

## Guided sender identity — review pending

Review agency-branding-sender, agency-sender-journey and shared-dns-record. Check the owner example separately from pending addresses, same-domain ambiguity, exact short and full hosts, CNAME and MX, partial DKIM or sending-host checks, handoff and resend failures, replacement and focus. Simulations do not establish real delivery, ownership, DNS propagation or inbox access. No per-record or MX verdict is available. The client example excludes the business default. A successful saved replacement overwrites the link address before verification. Confirm smallest widths and reduced motion. No changes to provider operations or tenant permissions.

### Sender identity guided setup — 17 December 2026

Review management and compact disclosure, both verification routes, replacement and resume, provider choice, exact DNS copies, routing separation, IT handoff, error recovery and reduced motion. Require signed-in owner and permission checks before acceptance. Synthetic evidence is not provider delivery or activation evidence. See [Sender review](CLIENT_SENDER_REVIEW.md).

### Sender identity visual refinement — pending approval

Review both methods in light and dark themes with pointer and keyboard, including reduced motion. Require aligned link controls, accurate host copying, distinct MX guidance, recoverable errors and a return to management showing the effective sender. A successful handoff only indicates submission. An authenticated domain need not be the active address.

Local synthetic owner review used the application components in Canonical with 320, 390, 680 and 980px containers and full width. Exercised keyboard entry, rejected link and retry, resend, replacement, resume, guided and complete records, separate routing, IT failure and recovery, partial checks and activation. Browser clipboard capture compared short host, full host and target. Provider outcomes were simulated. Delivery, external DNS, real mailbox access and persistent live account changes remain unverified. No acceptance or cutover is implied.
