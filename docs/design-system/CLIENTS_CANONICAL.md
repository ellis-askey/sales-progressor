# Clients review library

[Clients cards](http://localhost:3001/dev/canonical#clients-card-previews) · [Workspace previews](http://localhost:3001/dev/canonical#clients-workspaces) · [Components](http://localhost:3001/dev/canonical)

Each link opens its own specimen. Pick a state, use Mobile to constrain the container, or switch the shared theme. Replay remounts the example. Change the selected state, period or agency to exercise changes between values. All actions use fixtures. No new visual approvals are recorded.

## Cards and compositions

### Portfolio

| Review | Selectable examples | Production renderer |
|---|---|---|
| [First-use hero](http://localhost:3001/dev/canonical#clients-first-use) | First use, Failure then retry, Invitation failed, Read only, Loading, Unavailable · add, connect, validation, saving, success | [FutureClients](../../components/progression/FutureClients.tsx) |
| [Business identity and actions](http://localhost:3001/dev/canonical#clients-header) | First use, Mixed portfolio, Read only | [FutureClients](../../components/progression/FutureClients.tsx) |
| [Connection requests](http://localhost:3001/dev/canonical#clients-requests) | Mixed requests, Incoming only, Sent only, Empty, Large collection, Drawer retry, No message, Long name and message, Missing branding, Read only, Failure then retry, Resolved elsewhere, Loading, Refreshing, Unavailable · view all, accept, cancel, decline, withdraw, retry | [ConnectionRequests](../../components/progression/FutureClients.tsx) |
| [Commercial performance](http://localhost:3001/dev/canonical#clients-commercial) | Mixed portfolio, Two agencies, Large, Partial, Loading, Unavailable, Long names, One active agency, No sales, Zero fees, Missing fees, Restricted, Historical only, Zero values, Large figures · This month, All time, collapsed, expanded, keyboard, touch | [CommercialPerformance](../../components/progression/FutureClients.tsx) |
| [Client follow-up](http://localhost:3001/dev/canonical#clients-follow-up) | Mixed requirements, Pricing required, Invitation expired, Setup pending, Two requirements, Large portfolio, Payment method required, Plan paused, Business and agencies, All caught up, Historical only, Read only, Restricted, Long agency name, Missing branding, Partial information, Loading, Refreshing, Unavailable, Resolve requirements · view all, resolve, retry | [ClientFollowUp](../../components/progression/FutureClients.tsx) |
| [Agency portfolio card](http://localhost:3001/dev/canonical#clients-agency) | Active, Single active agency, Partial, Percentage, Tiered, Tenure, All exchanged, Setup pending, Ready for first sale, Ready · setup pending, First sale transition, Historical only, No pricing, Independent, Large figures, Large counts, Zero values, Missing fees, Missing prices, Missing contact, Multiple people, Missing branding, Failed logo, Long name, Bright branding, Dark branding, Restricted, Read only, Card required, Plan paused, Loading, Refreshing, Unavailable | [AgencyCard](../../components/progression/FutureClients.tsx) |
| [Removed clients trigger](http://localhost:3001/dev/canonical#clients-removed-trigger) | Toolbar, Empty, One agency, Several agencies, Large count, No active agencies, Loading, Restricted | [RemovedClientsTrigger](../../components/progression/FutureClients.tsx) |
| [Removed clients drawer](http://localhost:3001/dev/canonical#clients-removed) | Several agencies, One agency, Large collection, Matching search, No matches, Empty, Read only, Restricted, Loading, Refreshing, Unavailable, Confirm or cancel, Processing, Failure then retry, Resolved elsewhere, Final reinstatement | [RemovedClients](../../components/progression/FutureClients.tsx) |
| [Agency collection and filters](http://localhost:3001/dev/canonical#clients-collection) | Mixed portfolio, One agency, Small portfolio, Large, Removed only, Read only, Loading, Unavailable | [FutureClients](../../components/progression/FutureClients.tsx) |

### Agency overview

| Review | Selectable examples | Production renderer |
|---|---|---|
| [Agency identity and navigation](http://localhost:3001/dev/canonical#agency-identity) | Established, Setup pending, One person, Large team, Long names, Missing role, Missing contact, Missing logo, Failed logo, Independent, Removed, Restricted, Editing, Validation, Processing, Failure and retry, Action fails, Another agency, Loading, Refreshing, Unavailable | [FutureAgency](../../components/progression/FutureAgency.tsx) |
| [First sale](http://localhost:3001/dev/canonical#agency-launch) | New agency, Pricing required, Invalid pricing, Flat, Percentage, Tenure, Tiered, Zero fees, Pricing agreed, No sales, Independent, Card required, Plan paused, Pricing and billing, Billing unavailable, Import closed, Archived without sales, Historical, Read only, Restricted financial access, Long agency name, Large fees, Extensive tiers, Loading, Ready loading, Refreshing, Unavailable, Editor opened, Initial save fails | [FirstSale](../../components/progression/FirstSale.tsx) |
| [First sale and Agency setup](http://localhost:3001/dev/canonical#agency-first-pair) | New agency, Pricing agreed, No sales, Tiered, Tenure, Independent, Plan paused, Pricing and billing | [FutureAgency](../../components/progression/FutureAgency.tsx) |
| [Agency setup](http://localhost:3001/dev/canonical#agency-setup) | New agency, Valid invitation, Expired invitation, Processing, Invitation failure, Established, No sales, Logo only, Colour only, Independent, Missing contact, Missing role, Long names, Wide logo, Failed logo, Uploading, Upload failure, Invalid file, Colour picker, Unsaved colour, Saving, Save failure, Standard studio, Read only, Restricted, Refreshing, Loading, Compact loading, Unavailable | [AgencySetup](../../components/progression/AgencySetup.tsx) |
| [Exchange performance](http://localhost:3001/dev/canonical#agency-exchange) | Established, At target, Just above, Long exchange, Exceptional duration, Zero days, One day, Partial dates, No duration, No exchanges, No sales, Historical, Small sample, Large sample, Zero withdrawals, All exchanged, All withdrawn, Missing outcomes, Partial outcomes, Loading, Refreshing, Unavailable, Restricted | [ExchangePerformance](../../components/progression/ExchangeInstrument.tsx) |
| [Sales by status](http://localhost:3001/dev/canonical#agency-status) | Established, Active only, Historical, Large portfolio, One sale, Completed only, On hold only, Withdrawn only, Exchanged only, Large counts, Small share, Missing information, No sales, Loading, Refreshing, Unavailable, Restricted | [SalesStatus](../../components/progression/AgencyRows.tsx) |
| [Recent sales](http://localhost:3001/dev/canonical#agency-recent) | Established, Active only, Historical, Large portfolio, One sale, Missing photos, Failed photo, Missing information, Long addresses, No dates, No eligible records, No sales, Loading, Refreshing, Unavailable, Restricted | [RecentSales](../../components/progression/AgencyRows.tsx) |
| [Sales in agency overview](http://localhost:3001/dev/canonical#agency-sales-overview) | Established, Setup pending, Expired invitation, Connected, Existing sales without pricing, Partial data, Large portfolio, Long addresses, Missing information | [FutureAgency](../../components/progression/FutureAgency.tsx) |
| [Commercial contribution](http://localhost:3001/dev/canonical#agency-contribution) | Established, Existing sales without pricing, Partial earned, Partial expected, Partial data, Missing fees, Zero fees, Historical, All exchanged, Large figures, Read only, Restricted, Loading, Refreshing, Unavailable | [CommercialContribution](../../components/progression/CommercialContribution.tsx) |
| [Compact account access](http://localhost:3001/dev/canonical#agency-pending) | Setup pending, Expired invitation, No expiry, Connected, Independent, Missing contact, Long names, Read only, Restricted, Loading, Unavailable, Processing, Invitation failure | [AccountAccess](../../components/progression/AgencySetup.tsx) |

### Agency sales and reporting

| Review | Selectable examples | Production renderer |
|---|---|---|
| [Property collection](http://localhost:3001/dev/canonical#agency-sales) | Established, One sale, Large portfolio, Card required, Plan paused, Unknown terms, Unconfigured pricing, No sales, Existing sales without pricing, Active only, Historical, Partial data, Zero fees, Missing information, Removed, Restricted financial access, Loading, Unavailable · filter, sort, search, no matches, compact | [AgencySales](../../components/progression/AgencySales.tsx) |
| [Client reports](http://localhost:3001/dev/canonical#agency-reports) | Not yet available, Reporting concept, Missing logo · weekly, monthly, custom | [Reports](../../components/progression/FutureAgency.tsx) |
| [Bring in a sale](http://localhost:3001/dev/canonical#client-import) | Open migration, Failure then retry | [BringInSaleDrawer](../../components/progression/BringInSaleDrawer.tsx) |
| [Payment prerequisite](http://localhost:3001/dev/canonical#client-card-gate) | Card required, Plan paused | [AddCardGateModal](../../components/progression/AddCardGateModal.tsx) |

### Agency fees and invoices

| Review | Selectable examples | Production renderer |
|---|---|---|
| [Progression fees](http://localhost:3001/dev/canonical#agency-ledger) | Established, Historical, Partial data, Zero fees, No sales | [FutureAgency](../../components/progression/FutureAgency.tsx) |
| [Pricing agreement](http://localhost:3001/dev/canonical#agency-pricing) | Flat, Tiered, Percentage, Tenure, Save fails · edit, save, retry | [FutureAgency](../../components/progression/FutureAgency.tsx) |
| [Pricing editor](http://localhost:3001/dev/canonical#client-rate-card) | Flat editor, Tiered editor, Percentage editor, Tenure editor, Unconfigured pricing, Initial save fails, Save fails · dirty, invalid, save, retry | [AgencyPricing](../../components/progression/AgencyPricing.tsx) |
| [Current invoice](http://localhost:3001/dev/canonical#agency-invoice) | Invoice ready, Large portfolio, Zero fees, Unknown terms, Partial data, Missing recipient, Missing completion date, Nothing to invoice, Invoice loading, Invoice unavailable, Invoice failure, Invoice sent · pending, retry, sent, preview | [FutureAgency](../../components/progression/FutureAgency.tsx) |
| [Invoice history](http://localhost:3001/dev/canonical#agency-history) | Several invoices, One invoice, No invoices, History unavailable | [FutureAgency](../../components/progression/FutureAgency.tsx) |

### Agency settings

| Review | Selectable examples | Production renderer |
|---|---|---|
| [Main contact](http://localhost:3001/dev/canonical#agency-main) | Established, Setup pending, Independent, No director, Action fails | [AgencyRoster](../../components/progression/AgencyRoster.tsx) |
| [Colleagues](http://localhost:3001/dev/canonical#agency-colleagues) | Established, Independent, Expired invitation, Action fails · invite, edit, remove, file access | [AgencyRoster](../../components/progression/AgencyRoster.tsx) |
| [Invite a colleague](http://localhost:3001/dev/canonical#agency-invite) | One person, Action fails | [AgencyRoster](../../components/progression/AgencyRoster.tsx) |
| [Removed colleagues](http://localhost:3001/dev/canonical#agency-removed-people) | Established, Action fails | [AgencyRoster](../../components/progression/AgencyRoster.tsx) |
| [Branding studio](http://localhost:3001/dev/canonical#agency-branding) | Email studio, Standard studio, Missing logo, Independent, Save fails, Loading, Unavailable | [AgencyBrand](../../components/progression/AgencyBrand.tsx) |
| [Sender identity](http://localhost:3001/dev/canonical#agency-branding-sender) | Platform default, Agency default, Choose method, Address entry, Invalid address, Pending verification, Invalid link, Verification processing, Verification failed, Resend failure, Verified, Replacing sender, Domain entry, DNS generated, Provider selected, Provider unknown, Long DNS values, DNS pending, Partial DNS, DNS failure, Resumed domain, Activation required, Domain active, IT handoff, IT failure, Missing branding, Long address, Read only, Restricted, Expired session, Loading, DNS loading, Refreshing, Partial information, Unavailable | [AgencyBrand](../../components/progression/AgencyBrand.tsx) |
| [Interactive sender setup](http://localhost:3001/dev/canonical#agency-sender-journey) | Start setup | [AgencyBrand](../../components/progression/AgencyBrand.tsx) |
| [DNS record and copy controls](http://localhost:3001/dev/canonical#shared-dns-record) | CNAME, MX, Long host | [DnsRecord](../../components/progression/SenderDNS.tsx) |
| [Sending identity preview](http://localhost:3001/dev/canonical#shared-sender-preview) | Platform default, Verified, Long address, Partial information | [SenderEnvelope](../../components/progression/SenderPanels.tsx) |
| [Compact current sender](http://localhost:3001/dev/canonical#shared-current-sender) | Collapsed, Expanded, Partial information | [CurrentSender](../../components/progression/SenderPanels.tsx) |
| [Sending setup pathways](http://localhost:3001/dev/canonical#shared-sender-paths) | Choose method, Disabled | [SenderPaths](../../components/progression/SenderPanels.tsx) |
| [Email verification walkthrough](http://localhost:3001/dev/canonical#shared-verify-address) | Pending verification, Invalid link, Verification processing | [VerificationWalkthrough](../../components/progression/SenderPanels.tsx) |
| [DNS record navigator](http://localhost:3001/dev/canonical#shared-dns-navigator) | Guided, View all, Long DNS values | [RecordNavigator](../../components/progression/SenderDNS.tsx) |
| [Sending record collection](http://localhost:3001/dev/canonical#shared-dns-collection) | DNS generated, Long DNS values | [RecordCollection](../../components/progression/SenderDNS.tsx) |
| [Domain verification result](http://localhost:3001/dev/canonical#shared-dns-result) | DNS pending, Partial DNS, DNS failure, Domain active, Checking | [VerificationResult](../../components/progression/SenderDNS.tsx) |
| [DNS provider guidance](http://localhost:3001/dev/canonical#shared-dns-provider) | Choose provider, Provider selected, Provider unknown | [ProviderGuide](../../components/progression/SenderDNS.tsx) |
| [IT instructions](http://localhost:3001/dev/canonical#shared-dns-handoff) | IT handoff, IT failure | [ITInstructions](../../components/progression/SenderDNS.tsx) |
| [Incoming replies](http://localhost:3001/dev/canonical#agency-branding-replies) | Choose provider, App password, Connected, First sync, Reconnect, Invalid credentials, Admin approval, Check failed, Disconnect, Restricted, Loading, Unavailable · connect, disconnect | [AgencyBrand](../../components/progression/AgencyBrand.tsx) |
| [Signature configuration](http://localhost:3001/dev/canonical#agency-branding-signature) | Basic, Signature image, Custom, Missing signature, Save fails, Loading, Unavailable | [AgencyBrand](../../components/progression/AgencyBrand.tsx) |
| [Account access](http://localhost:3001/dev/canonical#agency-login) | Established, Setup pending, Independent pending, Action fails | [FutureAgency](../../components/progression/FutureAgency.tsx) |
| [Client relationship](http://localhost:3001/dev/canonical#agency-relationship) | Established, Historical, Removed, Action fails | [FutureAgency](../../components/progression/FutureAgency.tsx) |

### Business and team

| Review | Selectable examples | Production renderer |
|---|---|---|
| [Business identity](http://localhost:3001/dev/canonical#client-business-identity) | Named business, Short name | [BusinessIdentityForm](../../components/progression/BusinessIdentityForm.tsx) |
| [Team management and invitations](http://localhost:3001/dev/canonical#client-team-members) | Full team, Owner only, Pending invitations, Removed members · invite, confirm, resend, remove, reinstate | [BusinessTeamView](../../components/progression/BusinessTeamView.tsx) |
| [VAT registration](http://localhost:3001/dev/canonical#client-business-vat-form) | Registered, Not registered | [BusinessVatForm](../../components/progression/BusinessVatForm.tsx) |
| [Billing point](http://localhost:3001/dev/canonical#client-business-billing-point-form) | At exchange, At completion | [BusinessBillingPointForm](../../components/progression/BusinessBillingPointForm.tsx) |
| [Invoice schedule](http://localhost:3001/dev/canonical#client-invoice-schedule-form) | Manual, Automatic, Reminders | [InvoiceScheduleForm](../../components/progression/InvoiceScheduleForm.tsx) |
| [Business automations](http://localhost:3001/dev/canonical#client-business-automation-form) | Recommended, Off | [BusinessAutomationForm](../../components/progression/BusinessAutomationForm.tsx) |

## Reusable components

### Charts and empty states

| Review | Selectable examples | Production renderer |
|---|---|---|
| [Live portfolio](http://localhost:3001/dev/canonical#client-live-portfolio) | Shared portfolio, Small share, Single active agency, Historical only, Large counts, Bright branding, Dark branding, No branding | [LivePortfolio](../../components/progression/FutureClients.tsx) |
| [Illustrative portfolio](http://localhost:3001/dev/canonical#client-example-portfolio) | Example agencies | [ExamplePortfolio](../../components/progression/FutureClients.tsx) |
| [Exchange duration benchmark](http://localhost:3001/dev/canonical#client-duration) | Established, At target, Just above, Long exchange, Exceptional duration, Zero days, One day, Partial dates, No duration, No exchanges, No sales, Historical, Small sample, Large sample, Loading | [ExchangeDuration](../../components/progression/ExchangeInstrument.tsx) |
| [Sale outcomes](http://localhost:3001/dev/canonical#client-outcomes) | Established, Historical, No exchanges, No sales, Small sample, Large sample, Zero withdrawals, All exchanged, All withdrawn, Missing outcomes, Partial outcomes, Loading | [SaleOutcomes](../../components/progression/ExchangeInstrument.tsx) |
| [Sales status distribution](http://localhost:3001/dev/canonical#client-status-distribution) | Established, Active only, Historical, Large portfolio, One sale, Completed only, On hold only, Withdrawn only, Exchanged only, Large counts, Small share, No sales | [StatusDistribution](../../components/progression/AgencyRows.tsx) |
| [Recent property row](http://localhost:3001/dev/canonical#client-recent-property) | Established, Missing photos, Failed photo, Missing information, Long addresses, No dates, Historical, On hold only, Exchanged only | [RecentProperty](../../components/progression/AgencyRows.tsx) |
| [Commercial figures](http://localhost:3001/dev/canonical#client-income) | Established, Compact, Partial data, Zero fees, Historical | [Income](../../components/progression/FutureAgency.tsx) |
| [Financial amount](http://localhost:3001/dev/canonical#client-amount) | Known, Partial data, Missing fees, Zero fees | [Amount](../../components/progression/FutureClients.tsx) |

### Navigation and status

| Review | Selectable examples | Production renderer |
|---|---|---|
| [Collection preview footer](http://localhost:3001/dev/canonical#client-collection-footer) | Incoming requests, Sent requests, Agencies | [CollectionFooter](../../components/progression/FutureClients.tsx) |
| [Contextual settings navigation](http://localhost:3001/dev/canonical#client-settings-directory) | Agency settings, Business settings · wide, compact drawer | [SettingsDirectory](../../components/progression/SettingsDirectory.tsx) |
| [Sale pathways](http://localhost:3001/dev/canonical#client-sale-pathways) | Both pathways, New sale only | [SalePathways](../../components/progression/SalePathways.tsx) |

### Identity, rows and activity

| Review | Selectable examples | Production renderer |
|---|---|---|
| [Agency mark](http://localhost:3001/dev/canonical#client-mark) | Logo, Fallback | [Mark](../../components/progression/FutureClients.tsx) |
| [Communication preview](http://localhost:3001/dev/canonical#client-email-frame) | Preview, Interactive, Thumbnail, Loading | [MailFrame](../../components/progression/BrandStudio.tsx) |
| [Generated agency mark](http://localhost:3001/dev/canonical#client-mesh) | Short name, Long name | [AgencyMeshMark](../../components/progression/AgencyMeshMark.tsx) |

### Inputs and buttons

| Review | Selectable examples | Production renderer |
|---|---|---|
| [Client fee guidance](http://localhost:3001/dev/canonical#client-fee-help) | Open guidance | [FeeHelp](../../components/progression/ClientForm.tsx) |
| [Add or connect a client](http://localhost:3001/dev/canonical#client-editor) | New agency, Failure then retry, Invitation failed, Read only | [ClientForm](../../components/progression/ClientForm.tsx) |
| [Brand colour input](http://localhost:3001/dev/canonical#client-colour-input) | Agency colour, Light colour | [BrandColourInput](../../components/account/v2/BrandColourInput.tsx) |
| [Studio information popover](http://localhost:3001/dev/canonical#client-studio-help) | Sender details, Reply details | [Help](../../components/progression/BrandStudio.tsx) |
| [Business setting switch](http://localhost:3001/dev/canonical#client-setting-row) | On, Off, Locked | [SettingSwitch](../../components/progression/ClientSetting.tsx) |
| [Setting and save action](http://localhost:3001/dev/canonical#client-setting) | Editable, Pending, Disabled | [ClientSetting](../../components/progression/ClientSetting.tsx) |
| [Pricing amount input](http://localhost:3001/dev/canonical#client-money) | Set fee, Blank, Zero, Locked | [Money](../../components/progression/AgencyPricing.tsx) |
| [Sale entry actions](http://localhost:3001/dev/canonical#client-sale-entry) | Add sale, Import open, Compact, Card required, Plan paused | [BusinessSalesActions](../../components/progression/BusinessSalesActions.tsx) |

## Review boundaries

- The portfolio and agency pages own the shared loading and recovery layouts. Cards with their own loading treatment show it independently. The complete previews retain route-level states.
- The reports card opens on the shipped availability message. The reporting concept uses illustrative periods and has no delivery or scheduling actions.
- The billing prompt omits payment capture. The import drawer uses simulated submission. History links are inert and the invoice example cannot issue an invoice. DNS, mailbox and signature actions use the existing studio demos.
- Navigation and confirmation actions remain scoped to the preview. Use the complete previews to follow connections between cards.
- The [discovery index](../../app/dev/canonical/discovery.ts) owns component dependencies. [Client examples](../../app/dev/canonical/client-library.ts) lists the controls. Existing historical evidence applies only to the revision reviewed.

## Other families

The Completions schedule board and graduated gauge are registered as dependencies with gallery visibility off. They have no direct component specimens. The Reminders workspace uses a bucket-specific preview and the Completions collection uses collection-only mode. Neither requires reviewing a full page to inspect that card. This was a focused check of registration structure. No unrelated family was changed.

### [Contextual action pill](http://localhost:3001/dev/canonical#shared-contextual-pill)

Use a contextual pill beside a short administrative requirement. Keep the main action primary and low-emphasis utilities ghost. Use a trailing chevron for navigation and reserve processing and confirmation for mutations. Use the shared Button contextual variant or buttonClasses for links. Before acceptance, verify wrapping and keyboard focus in both themes, touch targets, reduced motion, failure recovery and successful completion. For Client follow-up, check that navigation leaves the count unchanged, confirmed updates retain sibling requirements, and incomplete or restricted data never yields a positive empty state.

### Agency card review

Verify distinct agency, contact, sales and pricing targets with keyboard and touch. Check both themes, responsive reflow, the sole active agency, historical access, partial totals and captured fees without new-sale pricing. Filtering must leave portfolio shares unchanged. Check setup, plan, billing and read-only actions, interrupted transitions and reduced motion before acceptance.

### Sender identity review

[Sender identity](/dev/canonical#agency-branding-sender) and [interactive configuration](/dev/canonical#agency-sender-journey) use SenderStudio. SenderArt owns the [illustrations](/dev/canonical#shared-sender-art) for the method choices, domain check and IT handoff. SenderPanels owns the [confirmed address](/dev/canonical#shared-sender-confirmation), preview, current sender and verification walkthrough. SenderDNS owns [record fields and copying](/dev/canonical#shared-dns-record), the navigator, full collection, provider guide, check results and instructions. Review the exact technical values in the record example. The input-like fields are read-only. Follow CLIENT_SENDER_REVIEW.md for safe interaction checks.
