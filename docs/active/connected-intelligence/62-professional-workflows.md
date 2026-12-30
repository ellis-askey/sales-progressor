# Professional workflows in Claude and ChatGPT

Live review for 4 January 2027 • opened 30 December 2026 • **release on hold**

Use the [pilot evidence](61-january-pilot.md) for the earlier local run. Every row is open until the outcome and relevant refusals have been checked on the intended revision. A named tool is a starting point for testing. Several rows share tools.

| Current assessment | Guides |
| --- | ---: |
| D · Direct operation available for the principal step, variants need verification | 12 |
| P · Partial support or adjacent evidence only | 53 |
| G · No matching implementation identified | 33 |
| T · Current signed-in TSP, identity provider or device step | 16 |

Guide counts cannot establish a percentage of professional functionality. Use the stable IDs in the [Help registry](../../../lib/command/help/registry.ts) to find each guide’s evidence files, access rules and path. W042 and W069 have multiple entries. The app has work outside the catalogue. T includes steps that may later support assisted handoff. Credentials and payment details stay in TSP. File contents require specific approval per document.

## File access release check

**Blocked on 30 December.** From the review checkout with a generated Prisma client run the following isolated check in addition to the normal pilot.

```
node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/mcp-pilot-verify.ts --file-access
```

The [pilot](../../../scripts/mcp-pilot-verify.ts) uses one synthetic negotiator and a disposable database. It compares the [file guard](../../../lib/security/agent-file-access.ts) and [live-file draft rule](../../../lib/services/file-page-context.ts) to the authenticated MCP. A difference exits with failure. It checks proposal availability without fetching any file. Initial result against the implementation at `9927db39` follows.

| Scenario | TSP file | MCP list, search, overview and document names | MCP document review |
| --- | --- | --- | --- |
| Ordinary colleague | Denied | **Returned** | Denied |
| File owner | Allowed | Returned | Allowed |
| Assigned | Allowed | Returned | Allowed |
| Assignment removed | Denied | **Returned** | Denied |
| Agency-wide access | Allowed | Returned | Allowed |
| Wider access within the same firm | Allowed | Returned | Allowed |
| Wider access outside the firm | Denied | **Returned** | Denied |
| Another person's draft | Denied | **Returned** | Denied |

One raw result from that run was `FILE ACCESS assignment removed deny {"list":true,"search":true,"overview":true,"documents":true,"documentReview":false}`. The app's authorisation helper checks ownership, assignment and the director-granted ceiling. The current MCP agency scope can include other files. This affects release even when the normal pilot passes. It is a synthetic finding. No inference about access to live records has been made.

- [ ] Founder decision on enforcing the live file boundary across all connector operations and on assignments outside a progressor’s business. Keep the MCP off staging until resolved and verified.
- [ ] After any change rerun this check and the complete pilot. Extend the comparison to counts, nested records, history, approvals, changes, file reassignment, business transfers and all direct and indirect reads. Check new and existing connections.
- [ ] Separate decision on a reviewed replacement-buyer operation. Verify isolation of prior buyers and pending communications before enabling it.

## Guide checklist

Record a test reference in the relevant column only after checking the business result and denials. A dash means unverified. Local means a workflow-level check. Passing discovery or one example call does not complete a workflow. For device steps check the handoff and return to the assistant.

| Guide | Professional goal | State | Related MCP operations | Outstanding work or case to verify | Local | Claude | ChatGPT |
| --- | --- | --- | --- | --- | --- | --- | --- |
| help.w001 | Choose the right account | T | — | Register an agency or business | — | — | — |
| help.w002 | Get back in | T | — | Sign in with password or identity provider | — | — | — |
| help.w003 | Recover a password | T | — | Recover credentials | — | — | — |
| help.w004 | Finish provider sign-up | T | — | Complete sign-up and any pending checks | — | — | — |
| help.w005 | Join as a director | T | — | Accept director invitation and set credentials | — | — | — |
| help.w006 | Join an existing team | T | — | Accept negotiator invitation and set credentials | — | — | — |
| help.w007 | Handle an invitation to move | T | — | Accept move and verify identity | — | — | — |
| help.w008 | Start without sales | P | `list_sales` `list_client_agencies` | First-use Hub, sample and membership setup | — | — | — |
| help.w009 | Find a page or file | P | `search_sales` | Page and shortcut search | — | — | — |
| help.w010 | See a colleague’s file | P | `search_sales` `get_sale_details` | Exercise own, assigned, wider and refused access | [Failed access check](#file-access-release-check) | — | — |
| help.w011 | Understand the business book | D | `list_sales` `list_client_agencies` | Compare member, wider, owner and disconnected books | [Pilot](../../../scripts/mcp-pilot-verify.ts) subset | — | — |
| help.w012 | Work from the Hub | P | `get_pipeline_overview` `get_work_queue` `get_sale_tasks` | Check Hub-specific cards, diary and care | — | — | — |
| help.w013 | Interpret counts and alerts | P | `get_notifications` `get_work_queue` | Badges, mark read and dismiss | — | — | — |
| help.w014 | Use the weather card | G | — | Location and forecast | — | — | — |
| help.w015 | Find recent changes | G | — | Audience-filtered product updates | — | — | — |
| help.w016 | Add a sale | P | `preview_create_sale` `create_sale` | Compare assignment, intake options, duplicates and downstream setup | — | — | — |
| help.w017 | Start work for a client | P | `list_client_agencies` `preview_create_sale` `create_sale` | Client connection and any billing intervention | — | — | — |
| help.w018 | Resume or abandon a draft | G | — | Save, resume, promote or discard a restricted draft | [Failed access check](#file-access-release-check) | — | — |
| help.w019 | Use a memorandum of sale | G | — | Import and attach a memorandum, including on relist | — | — | — |
| help.w020 | Bring in an existing sale | G | — | Migrate an existing sale with historic progress | — | — | — |
| files.find | Find and open a file | P | `list_sales` `search_sales` `get_sale_details` | Check visibility and pagination independently | [Failed access check](#file-access-release-check) | — | — |
| help.w022 | Understand the property file | P | `get_sale_details` `get_sale_activity` `get_sale_milestones` `get_evidence_log` | Compare all conditional panels and file history | — | — | — |
| help.w023 | Finish setup | P | `amend_sale_details` | Finish setup checklist and recovery | — | — | — |
| help.w024 | Correct property details | P | `preview_amend_sale_details` `amend_sale_details` `preview_amend_sale_price` `amend_sale_price` `preview_amend_share_of_freehold` `amend_share_of_freehold` | Verify each address, tenure, management and purchase variant | — | — | — |
| help.w025 | Update people or solicitors | P | `get_sale_contacts` `preview_contact_change` `manage_contact` `preview_assign_solicitor` `assign_solicitor` `preview_assign_broker` `assign_broker` | Check each contact role, partner and onward relationship | — | — | — |
| help.w026 | Record fees and referrals | P | `get_referral` `preview_amend_referral_fee` `amend_referral_fee` | Agent fees and earnings locks | — | — | — |
| help.w027 | Change who handles a sale | P | `preview_assign_file` `assign_file` | Verify transfers and service type changes | — | — | — |
| help.w028 | Pause or withdraw a sale | D | `preview_change_status` `change_status` | Test hold, withdraw and resume against chain and reminder effects | — | — | — |
| help.w029 | Handle a replacement buyer | G | — | Relist with a new buyer and retain isolated previous rounds | — | — | — |
| help.w030 | Record the introductory call | P | `get_handover` `preview_record_handover` `record_handover` | Test notes, move details and completion. Keep costs in TSP for now | [Pilot](../../../scripts/mcp-pilot-verify.ts) subset | — | — |
| help.w031 | Keep a note or send email | P | `get_sticky_notes` `preview_manage_sticky_note` `manage_sticky_note` `add_sale_note` `prepare_email` `preview_email` `send_email` | Personal contact history, positioning sticky notes and follow-ups | [Pilot](../../../scripts/mcp-pilot-verify.ts) sticky changes and held email | — | — |
| help.w032 | Invite or re-invite a client | P | `preview_invite_to_portal` `invite_to_portal` `get_portal_engagement` | Check resend, invite mode, expiry and recipient changes | — | — | — |
| help.w033 | Add and find documents | P | `get_documents` `preview_read_document` `read_document` | Upload, large files and native rendering after per-document consent | [Sharing subset](../../../scripts/mcp-pilot-verify.ts), simulated storage | — | — |
| help.w034 | Find file conversations | P | `get_correspondence` `search_inbound_correspondence` | Verify eligible message channels and thread replies | — | — | — |
| help.w035 | Understand WhatsApp on a file | G | — | File WhatsApp activity and pairing where available | — | — | — |
| help.w036 | Confirm what has happened | P | `get_sale_milestones` `preview_milestone_confirmation` `confirm_milestone` `get_checkpoints` `preview_checkpoint` `manage_checkpoint` | Exercise step-specific details, dependencies and date rules | — | — | — |
| help.w037 | Skip a step or correct an error | P | `preview_set_not_required` `set_not_required` `preview_reverse_milestone` `reverse_milestone` `preview_undo_milestone` `undo_milestone` `preview_retain_position` `confirm_retain_position` | Mortgage reinstatement and every reversal consequence | — | — | — |
| help.w038 | Read progress and outstanding work | P | `get_sale_milestones` `get_evidence_log` `get_checkpoints` | Compare display stages, eligibility and progress weights | — | — | — |
| help.w039 | Update survey or valuation | D | `preview_manage_booking` `manage_booking` | Verify booking, outcome, changed date and diary in staging | — | — | — |
| help.w040 | Get ready to exchange | P | `preview_confirm_exchange` `confirm_exchange` | Full multi-step reconciliation and exceptions | — | — | — |
| help.w041 | Correct a planned date | P | `get_sale_details` | Correct planned date with conflict detection | — | — | — |
| completion.confirm | Confirm actual completion | D | `preview_confirm_completion` `confirm_completion` | Check actual date, prior exchange, changed plans and duplicates | — | — | — |
| help.w112 | Record key collection | D | `get_handover` `preview_record_handover` `record_handover` | Check collection and correction on exchanged and completed sales | [Pilot](../../../scripts/mcp-pilot-verify.ts) | — | — |
| help.w043 | Read the diary and performance | P | `get_reporting` `get_pipeline_overview` | Exact diary and performance filters | — | — | — |
| help.w044 | Start or locate a chain | P | `get_chain_workspace` `get_chain_status` `preview_grow_chain` `grow_chain` | Start an unlinked chain, first-use permissions | — | — | — |
| help.w045 | Connect or rearrange a link | P | `preview_manage_chain_structure` `manage_chain_structure` `set_chain_solicitor` | Test every move and no-chain state | — | — | — |
| help.w046 | Invite a neighbouring agent | D | `preview_invite_chain_neighbour` `invite_chain_neighbour` | Check audience and delivery restrictions | — | — | — |
| help.w047 | Respond to an invitation | T | — | Claim, authenticate, confirm or decline invitation | — | — | — |
| help.w048 | Chase a link and mark readiness | P | `get_chain_assessment` `get_chain_checkins` `mark_chain_chased` `mark_chain_complete` `confirm_chain_ready` `log_chain_update` `save_chain_intel` `set_chain_progress` `preview_chain_resolution` `confirm_chain_resolution` | Neighbour settings, live chase delivery and conflicts | — | — | — |
| help.w049 | Understand a missing queue | P | `get_work_queue` | Explain self-managed history and absence of queue | — | — | — |
| help.w050 | Clear a reminder | P | `get_work_queue` `confirm_milestone` | Clear a specific reminder with any required prerequisite | — | — | — |
| help.w051 | Delay or bring back reminders | P | `manage_chase` | Bulk and individual snooze, extend and wake | — | — | — |
| help.w052 | Chase without duplicating contact | P | `get_automation_state` `manage_chase` | Check escalation, log conversion and preview before contact | — | — | — |
| help.w053 | Inspect a chase timeline | P | `get_sale_activity` `get_automation_state` | Match full conditional chase history | — | — | — |
| help.w054 | Find the next enquiry to act on | P | `get_enquiries` `get_work_queue` | Cross-file enquiry order and filters | — | — | — |
| help.w055 | Record progress or satisfaction | P | `manage_enquiry` `confirm_milestone` | Check every partial reply, movement and satisfaction rule | — | — | — |
| help.w056 | Chase a solicitor or defer | P | `preview_enquiry_chase` `send_enquiry_chase` `manage_enquiry` | Both chase types, defer and manual logging | — | — | — |
| help.w057 | Find clients due an update | D | `get_client_care` `get_work_queue` | Check joint sides, working days and Hub scope | [Pilot](../../../scripts/mcp-pilot-verify.ts) | — | — |
| help.w058 | Understand what restarts contact | P | `get_client_care` `get_sale_activity` `get_correspondence` | Classify events by side, voicemail, delivery and automation | [Pilot](../../../scripts/mcp-pilot-verify.ts) callback subset | — | — |
| help.w059 | Defer, pause or change frequency | D | `get_client_care` `preview_manage_client_care` `manage_client_care` | Test side overrides. Change the account default in TSP | [Pilot](../../../scripts/mcp-pilot-verify.ts) | — | — |
| help.w060 | Promise a callback | D | `get_client_care` `preview_manage_client_care` `manage_client_care` | Check the private phone record and linked task | [Pilot](../../../scripts/mcp-pilot-verify.ts) | — | — |
| help.w061 | Fix missing contact details | P | `get_sale_contacts` `manage_contact` | Verify care-specific details on current side | — | — | — |
| help.w062 | Create a personal or file task | P | `create_task` | Personal tasks without a file | — | — | — |
| help.w063 | Assign or request work | P | `manage_task` | Request and review flows and assignee discovery | — | — | — |
| help.w064 | Finish, restore or delete | P | `complete_task` `manage_task` | Creator-only deletion, restoration and review | — | — | — |
| help.w065 | Find a task or understand an alert | P | `get_sale_tasks` `amend_task` `reschedule_task` `snooze_task` | Personal queue and reminder history | — | — | — |
| help.w066 | Follow updates across files | P | `get_sale_activity` | Cross-file updates by day | — | — | — |
| help.w067 | Send, schedule or continue email | P | `prepare_email` `preview_email` `send_email` | Scheduled delivery and true threaded continuation | — | — | — |
| help.w068 | Find an automated email | P | `get_automation_state` `get_pending_emails` | Check history, forecasts, message preview and export | [Pilot](../../../scripts/mcp-pilot-verify.ts) subset | — | — |
| mail.pending.move | Move a pending email | D | `get_pending_emails` `preview_manage_pending_email` `manage_pending_email` | Check calendar rollover. Due, parked and MCP-controlled messages stay in TSP | [Pilot](../../../scripts/mcp-pilot-verify.ts) | — | — |
| help.w113 | Stop a pending email | D | `get_pending_emails` `preview_manage_pending_email` `manage_pending_email` | Check cancellation against delivery. Parked and MCP-controlled messages stay in TSP | [Pilot](../../../scripts/mcp-pilot-verify.ts) | — | — |
| help.w070 | Send now or diagnose failure | G | — | Send now, retry or diagnose suppression | — | — | — |
| help.w071 | Pause the right automation | P | `manage_chase` `change_status` | Compare audience, contact, step and file-level switches | — | — | — |
| help.w072 | File an incoming message | P | `search_inbound_correspondence` `get_correspondence` | Search connected mailbox and file inbound mail | — | — | — |
| help.w073 | Understand background activity | P | `get_automation_state` | Explain job eligibility and latest run | — | — | — |
| help.w074 | Find a solicitor or broker | D | `find_solicitor` `find_broker` | Verify directory results under both scopes | — | — | — |
| help.w075 | Maintain a preferred partner | G | — | Preferred firms, arrangements and linked cases | — | — | — |
| help.w076 | Understand performance and time periods | P | `get_reporting` | Team, period and director-only referral statistics | — | — | — |
| help.w077 | Maintain personal details | G | — | Agency profile, preferences and avatar | — | — | — |
| help.w078 | Secure or recover access | T | — | Password, two-factor and session management | — | — | — |
| help.w079 | Request data or account changes | T | — | Export personal data or request deletion | — | — | — |
| help.w080 | Invite and manage colleagues | G | — | Team invitations, membership and access | — | — | — |
| help.w081 | Respond to a business connection | G | — | Respond to business connection as director | — | — | — |
| help.w082 | Manage agency billing | P | `get_billing` | Billing adjustments and plan changes. Payment details stay in TSP | — | — | — |
| help.w083 | Missing alerts | P | `get_notifications` | Personal email and push preferences | — | — | — |
| help.w084 | Install and enable notifications | T | — | Install on device and grant notification permission | — | — | — |
| help.w085 | Connect or repair a mailbox | T | — | Connect or repair mailbox and provider credentials | — | — | — |
| help.w086 | Request a CRM connection | G | — | Record CRM integration request | — | — | — |
| help.w087 | Set who sends emails | G | — | Sender configuration and address verification | — | — | — |
| help.w088 | Edit or reset a template | G | — | Personal and company template edits and reset | — | — | — |
| help.w089 | Set automatic chase rules | G | — | Agency rules, weekly and enquiry settings | — | — | — |
| help.w090 | Configure the client experience | G | — | Agency portal defaults and file overrides | — | — | — |
| help.w091 | Prepare the welcome call | G | — | Welcome script preferences and examples | — | — | — |
| clients.first | Add a first client | P | `list_client_agencies` | Create or request a client connection | — | — | — |
| help.w093 | Maintain a client relationship | G | — | Rename, remove and reinstate client | — | — | — |
| help.w094 | Manage agency contacts | G | — | Contacts, invitation lifecycle and file access | — | — | — |
| help.w095 | Set client terms and defaults | G | — | Terms, features, links and mailbox settings | — | — | — |
| help.w096 | Manage the progression team | G | — | Progression membership, role and access | — | — | — |
| help.w097 | Set up the business | G | — | Business, VAT, billing point and time settings | — | — | — |
| help.w098 | Manage the platform plan | T | — | Manage subscription and collection through owner billing | — | — | — |
| help.w099 | Invoice clients | G | — | Invoice design, schedule, issue, payment state and reporting | — | — | — |
| help.w100 | Set business automation | G | — | Business chasing and automation | — | — | — |
| help.w101 | Set portal defaults | G | — | Business portal defaults and invitation mode | — | — | — |
| help.w102 | Verify a business sender | G | — | Business sender and domain verification | — | — | — |
| templates.share | Share templates | G | — | Share, edit and reset personal and shared templates | — | — | — |
| help.w104 | Check personal integrations | T | — | Member mailbox credentials and provider connections | — | — | — |
| help.w105 | Change personal details | G | — | Member profile and preferences | — | — | — |
| help.w106 | Manage account security | T | — | Business account password, two-factor and sessions | — | — | — |
| help.w107 | Choose business alerts | G | — | Business alert preferences | — | — | — |
| help.w108 | Ask for help and find a reply | G | — | Start, reply, attach and mark support messages read | — | — | — |
| help.w109 | Report an issue or suggest a change | G | — | Submit feedback with optional evidence | — | — | — |
| help.w110 | Change cookie preferences | T | — | Local consent and cookie preferences | — | — | — |
| help.w111 | Find relevant guidance | G | — | Search published role-eligible guides and open support | — | — | — |
| help.w114 | Connect an assistant | P | `get_connection_info` `list_pending_approvals` `check_approval_status` | Grant, reconnect, revoke and approve in signed-in TSP | — | — | — |

## Additional work found in the application

The professional surface includes route groups under account, billing and business settings as well as the main agent routes. Trace the page or drawer to the action and service, including actual write effects and refused roles. Treat redirects as entry points. Exclude development, audit, polish and preview pages, Command, Boardwalk, marketing, consumer portal operation and background workers as operators. Check portal and worker effects triggered by professionals.

- [ ] Hub, quick add, onboarding notices, preferences, dismissals, navigation counts and demo boundaries. Check hub-cards, nav-badges, dismiss-director-joined and agent-preferences.
- [ ] File summary, history drawer, sticky notes, extra property details, surveyor, onward people, contact suggestions, portal preview and consent. Check archived-round, file-summary, property-extras, file-surveyors, onward, onward-people and portal-display.
- [ ] Chain trial, claim, declined invitations, external check-ins and neighbouring agent emails. Compare trial-chains, dismiss-chain-decline, neighbour-chase and chain-email.
- [ ] Professional referral network, broker callbacks, service provider quote requests and survey recommendations. Verify route availability for each role.
- [ ] Weekly touch, draft updates, forecast targets, chasing voice and no-contact records. Reconcile with the canonical services and real filters.
- [ ] Mailbox filing, signatures, automated mail export, missed messages, delivery receipts, WhatsApp, billing adjustments, TSP service migration and sales invoices. Trace server actions and API routes.
- [ ] Test cross-workflow outcomes including start-of-day review, quiet clients, exchange readiness, weekly review and handover. Require exact supporting records and explicit uncertainty.

## Source inventory

The [drift check](../../../__tests__/mcp/professional-workflows.test.ts) walks 66 page files and two layouts, including account and business route groups. It found 92 action modules and 389 named imports plus 97 literal API paths or prefixes. An asterisk marks unresolved imports such as dynamic imports. These are review leads. Shared components, types, comments, parked and conditional pages can over-count. Calls created at runtime, indirect services, page-local actions and entry points outside these roots can be missed. Resolve each reference against its calling control, feature flag, role, record and business outcome before signing it off. Do not expose this list as a callable API.

The unmatched page review found redirects into billing, profile, business, chasing, Hub, new sale, partners and milestones. The list route uses a route group. Partner details and business email templates need their own checks. Agency Messages is parked, the progressor network checks the founder email and the admin redirect goes to Command. None should grant a new professional capability.

<details><summary>Page and layout roots</summary>

- `app/(account)/agent/account/billing/page.tsx`
- `app/(account)/agent/account/chasing/page.tsx`
- `app/(account)/agent/account/client-portal/page.tsx`
- `app/(account)/agent/account/connect-crm/page.tsx`
- `app/(account)/agent/account/connections/page.tsx`
- `app/(account)/agent/account/email-templates/page.tsx`
- `app/(account)/agent/account/emails/page.tsx`
- `app/(account)/agent/account/notifications/page.tsx`
- `app/(account)/agent/account/page.tsx`
- `app/(account)/agent/account/profile/page.tsx`
- `app/(account)/agent/account/security/page.tsx`
- `app/(account)/agent/account/team/page.tsx`
- `app/(account)/agent/account/welcome-call/page.tsx`
- `app/(business-settings)/agent/settings/billing/page.tsx`
- `app/(business-settings)/agent/settings/business/page.tsx`
- `app/(business-settings)/agent/settings/chases/page.tsx`
- `app/(business-settings)/agent/settings/client-portal/page.tsx`
- `app/(business-settings)/agent/settings/connections/page.tsx`
- `app/(business-settings)/agent/settings/email-templates/page.tsx`
- `app/(business-settings)/agent/settings/emails/page.tsx`
- `app/(business-settings)/agent/settings/invoices/page.tsx`
- `app/(business-settings)/agent/settings/notifications/page.tsx`
- `app/(business-settings)/agent/settings/page.tsx`
- `app/(business-settings)/agent/settings/profile/page.tsx`
- `app/(business-settings)/agent/settings/security/page.tsx`
- `app/(business-settings)/agent/team/page.tsx`
- `app/agent/admin/page.tsx`
- `app/agent/analytics/page.tsx`
- `app/agent/automated-emails/page.tsx`
- `app/agent/billing/payment-method/page.tsx`
- `app/agent/chains/page.tsx`
- `app/agent/clients/[agencyId]/page.tsx`
- `app/agent/clients/page.tsx`
- `app/agent/comms/page.tsx`
- `app/agent/completions/page.tsx`
- `app/agent/dashboard/page.tsx`
- `app/agent/enquiries/page.tsx`
- `app/agent/focus/page.tsx`
- `app/agent/help/page.tsx`
- `app/agent/hub/page.tsx`
- `app/agent/layout.tsx`
- `app/agent/messages/page.tsx`
- `app/agent/partners/[kind]/[id]/page.tsx`
- `app/agent/partners/page.tsx`
- `app/agent/progressor-network/page.tsx`
- `app/agent/quick-add/page.tsx`
- `app/agent/settings/automation/page.tsx`
- `app/agent/solicitors/page.tsx`
- `app/agent/support/page.tsx`
- `app/agent/to-do/page.tsx`
- `app/agent/transactions/(list)/page.tsx`
- `app/agent/transactions/[id]/activity/page.tsx`
- `app/agent/transactions/[id]/chain/page.tsx`
- `app/agent/transactions/[id]/chase/page.tsx`
- `app/agent/transactions/[id]/client-portal/page.tsx`
- `app/agent/transactions/[id]/documents/page.tsx`
- `app/agent/transactions/[id]/layout.tsx`
- `app/agent/transactions/[id]/messages/page.tsx`
- `app/agent/transactions/[id]/milestones/page.tsx`
- `app/agent/transactions/[id]/page.tsx`
- `app/agent/transactions/[id]/reminders/page.tsx`
- `app/agent/transactions/[id]/setup/page.tsx`
- `app/agent/transactions/[id]/todos/page.tsx`
- `app/agent/transactions/[id]/whatsapp/page.tsx`
- `app/agent/transactions/migrate/page.tsx`
- `app/agent/transactions/new/page.tsx`
- `app/agent/whats-new/page.tsx`
- `app/agent/work-queue/page.tsx`

</details>

<details><summary>Server action references by module</summary>

| Module | Imported names to reconcile |
| --- | --- |
| [advisor-portal](../../../app/actions/advisor-portal.ts) | `getAdvisorPortalLinkAction` |
| [agency](../../../app/actions/agency.ts) | `updateAgencyNameAction` |
| [agency-sales-invoice](../../../app/actions/agency-sales-invoice.ts) | `* checkAgencyInvoice sendAgencySalesInvoice` |
| [agent-demo](../../../app/actions/agent-demo.ts) | `getBusinessAgentDemoUrl` |
| [agent-preferences](../../../app/actions/agent-preferences.ts) | `markAgentBellReadAction markWhatsNewSeenAction sendTestPushAction updateAgentMobileTheme updateAgentNightMode updateAgentNotificationPrefAction updateAgentPushPrefAction updateAgentTheme updateAppColour updateBrandColor updateFileViewMode updateGlassPicksAction updateGlassStylesAction updateRetentionEmailOptOutAction updateThemeMode` |
| [archived-round](../../../app/actions/archived-round.ts) | `getArchivedDocumentUrl` |
| [auto-chase-preview](../../../app/actions/auto-chase-preview.ts) | `getAutoChasePreview` |
| [automated-emails](../../../app/actions/automated-emails.ts) | `cancelPendingEmail getMessageForPreview movePendingEmail sendPendingEmailNow` |
| [automation](../../../app/actions/automation.ts) | `extendHoldAction getEmailForPreview loadEmailSettings pauseClientEmails putFileOnHold reactivateFile renderEmailPreview resumeClientEmails saveAgentChasePrefsAction setContactEmailsPaused setContactStepConfirmPaused setEmailAudiencePaused setEnquiryChasePaused updateAgencyChasePolicy updateBusinessChasePolicy updateEmailPayload updateHoldReasonAction` |
| [billing-adjustments-agency](../../../app/actions/billing-adjustments-agency.ts) | `getMyBillingAdjustments respondToBillingAdjustmentAction` |
| [booking-confirmation](../../../app/actions/booking-confirmation.ts) | `confirmProvisionalBookingAction` |
| [brokers](../../../app/actions/brokers.ts) | `addBrokerForSaleAction addBrokerWithContactAction removePreferredBrokerAction upsertPreferredBrokerAction` |
| [chain-agents](../../../app/actions/chain-agents.ts) | `getSavedChainAgents` |
| [chain-email](../../../app/actions/chain-email.ts) | `buildChainEmailDraft composeChainQuestionsEmail` |
| [chain-intel](../../../app/actions/chain-intel.ts) | `addChainEntryAction removeChainNodeSolicitorAction saveChainIntelAction setChainCompleteAction setChainExchangeReadyAction setChainNodeSolicitorAction setChainNodeTagsAction setPlaceholderSearchAction toggleChainStepAction` |
| [chain-side-panel](../../../app/actions/chain-side-panel.ts) | `* getChainSidePanelData` |
| [chains](../../../app/actions/chains.ts) | `confirmNoChainAction markChainLinkChasedAction setChainLinkExchangeReadyAction undoNoChainAction` |
| [change-password](../../../app/actions/change-password.ts) | `changePasswordAction` |
| [chase-timeline](../../../app/actions/chase-timeline.ts) | `clearChaseThreadAction editChaseThreadAction previewChaseEmailAction rescheduleChaseThreadAction skipChaseThreadAction` |
| [chase-voice](../../../app/actions/chase-voice.ts) | `resetVoiceProfileAction` |
| [checkpoints](../../../app/actions/checkpoints.ts) | `archiveCheckpointAction confirmCheckpointAction createCheckpointAction nudgeCheckpointAction` |
| [client-care](../../../app/actions/client-care.ts) | `changeCare promiseCallback readHubCareSide updateCareContacts` |
| [comms](../../../app/actions/comms.ts) | `deleteCommAction editCommAction getNoteContextAction importWhatsAppChatAction logCommAction logPortalLinkCopiedAction reactToCommAction reactToMilestoneAction replyToNoteAction undoWhatsAppImportAction` |
| [completions](../../../app/actions/completions.ts) | `completeFileAction setKeysReleasedAction` |
| [compose](../../../app/actions/compose.ts) | `cancelScheduledComposeEmailAction findContinuableThreadAction getComposeContextAction listScheduledComposeEmailsAction searchComposeSales sendComposedEmail` |
| [confirm-review-queue](../../../app/actions/confirm-review-queue.ts) | `cancelPendingConfirmEmails getPendingConfirmQueueForFile sendPendingConfirmEmailsNow updateDigestForRecipient` |
| [contact-suggestions](../../../app/actions/contact-suggestions.ts) | `applyContactPhoneSuggestionAction dismissContactPhoneSuggestionAction` |
| [contacts](../../../app/actions/contacts.ts) | `createContactAction deleteContactAction generatePortalTokenAction reissuePortalTokenAction updateContactAction` |
| [crm-connect](../../../app/actions/crm-connect.ts) | `requestCrmConnectionAction` |
| [delete-my-account](../../../app/actions/delete-my-account.ts) | `deleteMyAccount` |
| [demo](../../../app/actions/demo.ts) | `getOrCreateDemoSaleAction` |
| [demo-tour](../../../app/actions/demo-tour.ts) | `markDemoTourSeenAction` |
| [dismiss-chain-decline](../../../app/actions/dismiss-chain-decline.ts) | `dismissChainDecline` |
| [draft-update](../../../app/actions/draft-update.ts) | `saveDraftNoteAction sendDraftClientUpdateAction` |
| [email-suggestions](../../../app/actions/email-suggestions.ts) | `applyEmailSuggestionAction dismissEmailSuggestionAction` |
| [email-templates](../../../app/actions/email-templates.ts) | `createEmailTemplate deleteEmailTemplate duplicateEmailTemplate getMyTemplateFooter getTemplatePreviewContext listEmailTemplates updateEmailTemplate` |
| [enquiries](../../../app/actions/enquiries.ts) | `* getEnquiryChaseEmailAction getEnquiryHistoryAction logEnquiryChaseAction logEnquiryMovementAction markEnquiriesRaisedAction markEnquiriesSatisfiedAction markEnquiryChasedAction markRaiseChasedAction sendEnquiryChaseAction setEnquiryExpectedDateAction setEnquiryOutstandingAction setEnquiryPackHoldAction setEnquirySnoozeAction snoozeEnquiryRaiseAction` |
| [exchange-day](../../../app/actions/exchange-day.ts) | `cancelExchangeDayAction startExchangeDayAction` |
| [experimental-appearance](../../../app/actions/experimental-appearance.ts) | `setExperimentalAppearanceAction` |
| [export-my-data](../../../app/actions/export-my-data.ts) | `exportMyData` |
| [file-hero-contacts](../../../app/actions/file-hero-contacts.ts) | `getFileHeroContactsAction` |
| [file-preview](../../../app/actions/file-preview.ts) | `* getFilePreviewExtras` |
| [file-summary](../../../app/actions/file-summary.ts) | `getFileSummaryAction refreshFileSummaryAction` |
| [file-surveyors](../../../app/actions/file-surveyors.ts) | `getSavedSurveyors` |
| [forecast-target](../../../app/actions/forecast-target.ts) | `setAgencyMonthlyFeeTarget` |
| [future-glass-automated-emails](../../../app/actions/future-glass-automated-emails.ts) | `getFutureGlassEmailPreview getFutureGlassForecastPreview` |
| [hub-cards](../../../app/actions/hub-cards.ts) | `dismissHubCardAction` |
| [intro-call](../../../app/actions/intro-call.ts) | `* completeIntroCallAction getIntroCallDataAction saveClientCostsAgentAction saveIntroCallNotesAction saveMoveInfoAgentAction` |
| [invite-director](../../../app/actions/invite-director.ts) | `cancelDirectorInvitation inviteDirector resendInvitation` |
| [invite-negotiator](../../../app/actions/invite-negotiator.ts) | `cancelNegotiatorInvitation inviteNegotiator resendNegotiatorInvitation` |
| [join-requests](../../../app/actions/join-requests.ts) | `approveJoinRequestAction rejectJoinRequestAction` |
| [manual-tasks](../../../app/actions/manual-tasks.ts) | `* createFutureGlassManualTaskAction createManualTaskAction deleteManualTaskAction dismissPossiblePromiseAction nudgeTaskAction promotePossiblePromiseAction updateFutureGlassManualTaskAction updateManualTaskAction` |
| [messaging](../../../app/actions/messaging.ts) | `fetchStaffSideAction markStaffConversationReadAction sendStaffMessageAction` |
| [migrate-sale](../../../app/actions/migrate-sale.ts) | `migrateBoardwalkSaleAction` |
| [milestones](../../../app/actions/milestones.ts) | `* changeBookingDateAction confirmDiaryEventAction confirmExchangeReconciliationAction confirmMilestoneAction executeUndoMilestoneAction getExchangeReconciliationList getUndoImpactAction markNotRequiredAction reconcileClaimMilestonesAction reinstateAsMortgageBuyerAction reverseMilestoneAction setSearchesExpectedBackAction` |
| [nav-badges](../../../app/actions/nav-badges.ts) | `getNavBadgeCountsAction` |
| [neighbour-chase](../../../app/actions/neighbour-chase.ts) | `draftLinkChaseAction draftNeighbourChaseAction getLinkChaseContextAction getNeighbourChaseContextAction openLinkChaseInEmailAction openNeighbourChaseInEmailAction sendLinkChaseAction sendNeighbourChaseAction setNeighbourAgentAction` |
| [onward](../../../app/actions/onward.ts) | `confirmOnwardSellerStepAction confirmOnwardStepAction confirmRelatedBuyerStepAction confirmRelatedSaleStepAction getOnwardSellerViewAction getOnwardTrackerViewAction getRelatedBuyerViewAction getRelatedSaleViewAction openOnwardSellerAction openOnwardTrackerAction openRelatedBuyerAction openRelatedSaleAction previewOnwardNudgeAction sendOnwardNudgeAction setOnwardRelatedAddressAction setOnwardSellerTypeFactsAction setOnwardTypeFactsAction setRelatedBuyerTypeFactsAction setRelatedSaleTypeFactsAction undoOnwardSellerStepAction undoOnwardStepAction undoRelatedBuyerStepAction undoRelatedSaleStepAction` |
| [onward-people](../../../app/actions/onward-people.ts) | `getOnwardMatchContextAny saveOnwardPersonTiesAction` |
| [pending-inbound](../../../app/actions/pending-inbound.ts) | `dismissPendingEmailAction dismissPendingEmailsAction filePendingEmailAction filePendingEmailsAction` |
| [portal](../../../app/actions/portal.ts) | `portalSaveCostsAction portalSaveSettingsAction` |
| [portal-display](../../../app/actions/portal-display.ts) | `setAgencyAiExplainEmail setAgencyAutoInvite setAgencyPortalDisplay setTransactionKeyDatesOverride` |
| [portal-glass](../../../app/actions/portal-glass.ts) | `updatePortalGlassPicksAction` |
| [portal-invite](../../../app/actions/portal-invite.ts) | `inviteNewClientToPortalAction resendPortalInviteAction` |
| [portal-preview](../../../app/actions/portal-preview.ts) | `getOrCreateBusinessPreviewPortalUrl getOrCreatePreviewPortalUrl regenerateBusinessPreviewLink regeneratePreviewLink` |
| [professionals](../../../app/actions/professionals.ts) | `addProfessionalAction removeProfessionalAction updateProfessionalAction` |
| [profile](../../../app/actions/profile.ts) | `addProfilePhone markProgressorWelcomeSeenAction markWelcomeSeenAction updateProfileAction` |
| [progression-clients](../../../app/actions/progression-clients.ts) | `* addClientAgencyAction cancelBusinessPlanAction cancelClientInviteAction cancelTeamInviteAction createClientSetupLinkAction editClientPersonAction inviteClientColleagueAction inviteTeamMemberAction makeClientMainContactAction reactivateBusinessPlanAction reinstateClientAgencyAction reinstateClientPersonAction reinstateTeamMemberAction removeClientAgencyAction removeClientPersonAction removeTeamMemberAction renameClientAgencyAction requestConnectAgencyAction resendClientInviteAction resendClientPersonInviteAction resendTeamInviteAction respondToConnectionRequestAction saveBusinessAutomationAction saveInvoiceDesignAction saveProgressorChasePrefsAction sendClientInvoiceAction setBusinessInviteMode setBusinessMemberViewAllAction setBusinessPortalDefaultAction setBusinessShowTimeOnFileToAgentsAction setClientFeeModelAction setClientInvoicePaidAction setClientPersonFileAccessAction syncBusinessSubscriptionAction updateBusinessBillingPointAction updateBusinessIdentityAction updateBusinessShortNameAction updateBusinessVatAction updateInvoiceScheduleAction withdrawConnectionRequestAction` |
| [progression-migration](../../../app/actions/progression-migration.ts) | `migrateSaleAction` |
| [progressor-network](../../../app/actions/progressor-network.ts) | `dismissNetworkRequestAction requestConnectProgressorAction respondToNetworkRequestAction toggleProgressorSaveAction withdrawNetworkRequestAction` |
| [property-extras](../../../app/actions/property-extras.ts) | `removePropertyPhotoAction removeWhatsappGroupInviteUrlAction setPropertyPhotoAction setWhatsappGroupInviteUrlAction` |
| [reminder-history](../../../app/actions/reminder-history.ts) | `reminderHistory` |
| [resend-queued-email](../../../app/actions/resend-queued-email.ts) | `resendQueuedEmailAction` |
| [send-quote-link](../../../app/actions/send-quote-link.ts) | `sendQuoteLinkToBuyerAction` |
| [sent-chase-email](../../../app/actions/sent-chase-email.ts) | `getSentChaseEmailAction` |
| [sessions](../../../app/actions/sessions.ts) | `signOutAllDevicesAction` |
| [signature](../../../app/actions/signature.ts) | `applySignatureSourceAction previewSignatureAction saveSignOffAction saveSignatureAction sendSignatureTestAction` |
| [solicitors](../../../app/actions/solicitors.ts) | `addRecommendedSolicitorWithContactAction getSolicitorFirmHandlersAction removeRecommendedSolicitorAction saveAgencyFirmNoteAction upsertRecommendedSolicitorAction` |
| [start-hub-chain](../../../app/actions/start-hub-chain.ts) | `*` |
| [sticky-notes](../../../app/actions/sticky-notes.ts) | `createStickyNote deleteStickyNote updateStickyNote` |
| [support](../../../app/actions/support.ts) | `getSupportConversationAction listSupportConversationsAction markSupportReadAction sendSupportMessageAction startSupportConversationAction` |
| [survey-booking](../../../app/actions/survey-booking.ts) | `getSurveyBookingOptions recordSurveyBooking` |
| [survey-email](../../../app/actions/survey-email.ts) | `buildSurveyorEmailDraft` |
| [tasks](../../../app/actions/tasks.ts) | `advanceChaseTaskAction advanceManyChaseTasksAction chaseNowFromLogAction completeTaskAction extendReminderSnoozeAction getTransactionReminderCountAction markStepsChasedAction runReminderEngineAction snoozeManyAction snoozeTaskAction wakeupReminderAction` |
| [transaction-summary](../../../app/actions/transaction-summary.ts) | `generateTransactionSummaryAction` |
| [transactions](../../../app/actions/transactions.ts) | `* acknowledgeRelistAction applyRelistFileUpdatesAction assignUserAction attachRelistMosAction changeStatusAction clearChainReconnectPendingAction clearChainSetupPendingAction confirmSaleDetailsAction createTransactionAction discardDraftAction getPriorEarnedReferralAction getSaleDetailsDelta getSolicitorPortalLinkAction reassignAgentAction recalibrateExchangeDateAction recoverSaleSetupAction relistTransactionAction reviseOverdueExchangeDateAction saveAddressAction saveAgentFeeAction saveBrokerReferralAction saveCompletionDateAction saveContactEmailAction saveDraftAction saveHousingAssociationAction saveIsShareOfFreeholdAction saveOverrideDateAction savePriceAction savePurchaseTypeAction saveSolicitorsAction snoozeExchangeReminderAction switchServiceTypeAction toggleSuppressPortalConfirmEmailsAction` |
| [two-factor](../../../app/actions/two-factor.ts) | `disableTwoFactor enableTwoFactor getTwoFactorStatus startTwoFactorEnrollment` |
| [user-weather](../../../app/actions/user-weather.ts) | `setUserWeatherPostcode` |
| [welcome-call-script](../../../app/actions/welcome-call-script.ts) | `getAgencyWelcomeCallScriptAction getWelcomeCallScriptAction updateAgencyWelcomeCallScript updatePersonalWelcomeCallScript` |
| [welcome-examples](../../../app/actions/welcome-examples.ts) | `welcomeFixture welcomePreview welcomeTest` |
| [welcome-journey](../../../app/actions/welcome-journey.ts) | `checkpointWelcome loadWelcome welcomeAddresses` |
| [whatsapp-cloud](../../../app/actions/whatsapp-cloud.ts) | `listThreadMessagesAction markThreadReadAction sendWaMessageAction` |

</details>

<details><summary>API path candidates</summary>

- `/api/agency/users`
- `/api/agent/agency-logo`
- `/api/agent/analytics-export`
- `/api/agent/automated-emails/export`
- `/api/agent/business/invoice-logo`
- `/api/agent/business/invoices/`
- `/api/agent/chases/preview`
- `/api/agent/clients/`
- `/api/agent/compose-signature-preview`
- `/api/agent/email-studio/test`
- `/api/agent/email-templates`
- `/api/agent/explain-email`
- `/api/agent/flag`
- `/api/agent/memo-parse`
- `/api/agent/milestone-emails`
- `/api/agent/notifications`
- `/api/agent/onboarding-progress`
- `/api/agent/portal-invite-skip`
- `/api/agent/push-subscribe`
- `/api/agent/pwa`
- `/api/agent/recent-files`
- `/api/agent/search`
- `/api/agent/send-instructions-email`
- `/api/agent/settings/email-templates`
- `/api/agent/settings/email-theme`
- `/api/agent/settings/milestone-emails`
- `/api/agent/settings/sender`
- `/api/agent/signature-image`
- `/api/agent/team`
- `/api/agent/team/`
- `/api/agent/team/pending`
- `/api/agent/to-do/assignees`
- `/api/agent/upload-avatar`
- `/api/agent/upload-property-photo`
- `/api/agent/verified-emails`
- `/api/agent/verified-emails/`
- `/api/agent/verified-emails/detect-registrar`
- `/api/agent/verified-emails/domain`
- `/api/agent/verified-emails/inbox`
- `/api/agent/verified-emails/inbox/confirm`
- `/api/agent/whatsapp/auto-tasks`
- `/api/agent/whatsapp/disconnect`
- `/api/agent/whatsapp/pair`
- `/api/agent/whatsapp/status`
- `/api/ai/chase-followup`
- `/api/ai/draft-update`
- `/api/ai/generate-chase`
- `/api/ai/generate-enquiry-chase`
- `/api/ai/refine-email`
- `/api/area-sales`
- `/api/billing/acknowledge`
- `/api/billing/business/setup-intent`
- `/api/billing/invoice-pdf/`
- `/api/billing/invoice-pdf/preview`
- `/api/billing/setup-intent`
- `/api/broker-firms`
- `/api/broker-firms/`
- `/api/chain/dismiss-decline`
- `/api/chain/routes`
- `/api/chains`
- `/api/chains/`
- `/api/chains/activity`
- `/api/chains/link-candidates`
- `/api/chains/notifications/`
- `/api/chase/send-email`
- `/api/chase/signature-preview`
- `/api/comms`
- `/api/consent`
- `/api/cron/client-chase`
- `/api/cron/solicitor-chase`
- `/api/feedback`
- `/api/file-time/end`
- `/api/file-time/heartbeat`
- `/api/file-time/start`
- `/api/integrations/imap/connect`
- `/api/integrations/imap/disconnect`
- `/api/integrations/imap/send`
- `/api/integrations/imap/status`
- `/api/integrations/imap/sync`
- `/api/integrations/outlook/connect`
- `/api/integrations/outlook/disconnect`
- `/api/integrations/outlook/status`
- `/api/integrations/outlook/sync`
- `/api/mcp/oauth/authorize`
- `/api/portal/`
- `/api/portal/invite`
- `/api/portal/push-subscribe`
- `/api/property-intel`
- `/api/property-intel-lookup`
- `/api/solicitor-firms`
- `/api/solicitor-firms/`
- `/api/solicitor-handlers/`
- `/api/solicitor-intel`
- `/api/support/attachments/`
- `/api/support/attachments/upload-url`
- `/api/transactions/`
- `/api/view-as/stop`

</details>

## Release checks

- [ ] Inventory every callable action from professional pages, shared drawers and API routes. Reconcile every remaining gap and record excluded operations with reasons.
- [ ] Compare outcomes with the app as an agency director, ordinary and wider-access negotiators, business owner, assigned and wider members, and eligible internal progressor. Check denied roles, flags, revoked grants, disconnected clients and stale access.
- [ ] Test current and archived buyers, duplicate attempts, conflicting updates, audit history, outbox, reminders and billing in isolated fixtures. Confirm no real communication, payments or production changes.
- [ ] Complete branch review, Help evidence review, staging approval and deployed-revision checks. Use controlled staging accounts.
- [ ] Run each eligible workflow in native Claude and ChatGPT. Verify discovery, approval, refusal and actual saved outcome against TSP. Record client, role, revision, date and safe evidence. Keep failures open.
