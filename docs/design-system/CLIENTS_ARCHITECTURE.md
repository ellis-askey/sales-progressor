# Clients architecture • local review

The three-account appearance gate still chooses the renderer. The table describes Future Glass. Current retains its existing screens. Old URLs for People, Access, Branding and sender or mailbox callbacks remain readable. The in-page selector and contextual shortcuts share destinations. Back and Forward follow the URL.

| Location | Capabilities |
| --- | --- |
| /agent/clients | Create a managed client or request an existing agency connection. Handle incoming and outgoing requests, invitation recovery, removed clients and reinstatement. Search by agency or contact, filter, open agency records, set fees or start sales. The illustrative first portfolio is separate from real account data. |
| Portfolio summary | Earned fees at exchange and exchange count can switch between the London calendar month and all time. Active count, agreed value and expected unexchanged fees remain current. Missing terms or prices qualify the figures. Follow-up links go to the appropriate pricing, access or billing page. Optional branding produces no task. |
| /agent/settings/business | Business identity and short name, paid team seats and file visibility, VAT, invoice billing point, design, scheduling and automation preferences. Change areas without unmounting visited forms. A drawer handles navigation on narrow screens. Subscription, payment method, ledger, chase rules, email configuration, portal and connections open their existing account pages separately. Personal settings remain in the account navigation. |
| Agency header and Overview | Rename, main contact, account status, launch and eligibility, optional agency branding, performance, sales by status, recent files and commercial contribution. The performance ring follows the existing conversion calculation. Select a status to inspect matching sales. |
| ?tab=sales | Active and historical properties, agent, status, search, filters, sorting, financial columns, file navigation, new sale and migration subject to existing checks. |
| ?tab=reports | Unavailable in the application. No reporting engine, delivery or schedules. The gallery uses illustrative periods and agency-facing metrics only. Neither the invoice ledger nor private fee data is a client report. |
| ?tab=fees | Expected, earned and average fees, pricing agreement and the existing four-model editor. Existing assignments keep their terms. Existing VAT, period preview, invoice download and send actions live here alongside owner and agency scoped invoice PDFs. |
| ?tab=settings&section=people | Main contact, colleagues, invitations, role display, editing and person-level permissions. |
| ?tab=settings&section=branding | Agency identity, logo, colours and the existing email design renderer. |
| ?tab=settings&section=communications | Sender, domain authentication, reply mailbox, provider recovery and sign-off. |
| ?tab=settings&section=access | Account setup links, access, relationship boundaries and removal safeguards. Reinstatement is in Clients. |

## Visual revision

The agency card’s Live portfolio opens the agency sales collection. Its share uses the full active portfolio even during filtering and is omitted when there is no comparison. Commercial performance has a separate agency breakdown. The period selector only changes earnings and exchange count. Follow-up groups combine links without changing eligibility.

ExchangeInstrument uses recorded average days against an 84-day reference. Current sale statuses are mutually exclusive and open the same classifications in Sales. Exchanges can include completed sales, so conversion and withdrawal rates remain separate measures. A missing duration never becomes zero days.

SettingsDirectory groups People and Branding under Agency, Sender, Incoming replies and Signature under Communications, and Access and relationship under Management. Business settings use the same navigation with business-specific groups. The compact directory opens in a drawer.

This revision supersedes visual evidence for the changed instruments, profile cards, first use, financial documents and settings. Existing service evidence remains scoped to unchanged behaviour. Manual review is still pending.

## Review scope

Canonical uses the application components with isolated inputs. Review clients-first-use, clients-portfolio, clients-team, agency-overview, agency-sales, agency-sales-compact, agency-reports, agency-fees and agency-settings plus the detailed agency branding, People and Access examples.

Supersede prior screenshots, layout, routing, pane transition, focus, responsive and gallery acceptance for these compositions. Retain the prior scoped evidence for unchanged assignment, invoice integrity, access guards, account gating and validation logic. The new portfolio roll-up, invoice history scoping and integrated navigation require independent review. No acceptance or cutover is implied.

Targeted TypeScript passed. The navigation, client programme and canonical governance suites passed 26 tests. Signed-in samples covered light and dark layouts at desktop and phone sizes. The five primary destinations updated the URL, Back returned from Sales to Reports, and On hold opened the matching 8 of 48 fixture properties. A draft business name survived the drawer switch to VAT and a desktop resize. No draft was saved. These are samples, not sign-off. The normal authenticated session and the Canonical gallery were not exercised directly.

The signed-in browser sample uses a local copy of the application and disposable owner data. External network requests are blocked. This does not demonstrate live delivery, provider configuration, payments or remote captured pricing. The normal localhost compatibility mode remains visual review only. Historical reconciliation and migration release blockers remain open.
