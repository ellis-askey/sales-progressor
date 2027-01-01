# Professional workflows in Claude and ChatGPT

Live review for 4 January 2027 • opened 30 December 2026 • **release on hold**

Use the [pilot evidence](61-january-pilot.md) for the earlier local run. Every row is open until the outcome and relevant refusals have been checked on the intended revision. A named tool is a starting point for testing. Several rows share tools.

**77%** of the 100 chat workflows have a direct operation for the main step. That is 77 of 113 active workflows (68.1%) when including the 13 signed-in or device steps. The other 23 chat workflows have partial coverage. Both hosted columns are still empty. These counts measure which actions are available locally. The amount of work varies between workflows. A release still needs separate testing and approval.

| Current assessment | Guides |
| --- | ---: |
| D · Direct operation available for the principal step, variants need verification | 77 |
| P · Partial support or adjacent evidence only | 23 |
| G · No matching implementation identified | 0 |
| T · Current signed-in TSP, identity provider or device step | 13 |
| X · Retired professional workflow, separate from coverage | 1 |

Five [additional appointment guides](#open-decisions-and-remaining-work) on staging are outside the original 100. Comparing stable guide IDs at `57cfde22` and [staging `522da54c`](https://github.com/ellis-askey/sales-progressor/blob/522da54c/lib/command/help/registry.ts) gives 119 distinct guides, including the retired workflow. At that checkpoint 77 of 118 active guides (65.3%) had their main action in the local connector. This comparison includes signed-in steps and the five unassessed appointment guides.

The table records some local evidence on 114 of 114 rows, including failed comparisons. Verified in hosted Claude on 0 rows and in ChatGPT on 0 rows. A link can describe only one step and does not certify the guide.

**Zero unmatched guides does not mean full coverage.** For example, an assistant can request a memorandum from a draft. Upload, extraction and submission still happen in TSP. See the [implementation review](#implementation-review) for other open actions and API methods.

Guide counts cannot establish a percentage of professional functionality. Use the stable IDs in the [Help registry](../../../lib/command/help/registry.ts) to find each guide’s evidence files, access rules and path. W042 and W069 have multiple entries. The app has work outside the catalogue. T includes steps that may later support assisted handoff. Credentials and payment details stay in TSP. File contents require specific approval per document.

### Putting an overdue date back

- [x] [Personal sending](https://github.com/ellis-askey/sales-progressor/commit/5b047bb1) matched GitHub. W062, W063 and W064. A new deadline still needs to be today or later in the UK. If a reviewed personal, general request or file handover change moved or cleared an overdue date, an eligible user can put that one date back with separate approval. The task must still be visible and editable.
- [x] Use the saved version, previousDueDate as dueDate and restoreDateRef with the same update operation. The [shared task rule](../../../lib/services/task-date-undo.ts) is unchanged. The [assistant check](../../../lib/services/mcp-task-date.ts) limits restoration to the same person, task, connection and latest revision, without returning the browser key. Additional edits, replays, transfers to a different connection and older versions fail.
- [x] Local checks passed for 153 task scenarios, 46 HTTP, 448 general, 284 database and 200 acceptance checks plus 1,093 tests in 128 suites. Both signed-in browser cases passed. The director restored the same overdue date with fresh approval and a replay failed. Stripe.js was unavailable in the isolated browser. No live mail, payments or client connections.
- [x] **Help impact** W064 retry. [One private proposal](../../../prisma/migrations/20270101213000_help_mcp_task_undo/migration.sql). No publication.
- [ ] Compare both hosted assistants. Shared review variants remain open. The [approved task scope](41-phase2-plan.md) leaves permanent deletion with the creator in TSP.

### Choosing a personal sender

- [x] [Portal settings](https://github.com/ellis-askey/sales-progressor/commit/57cfde22) matched GitHub. W085, W087, W102 and W104. With Personal settings and drafts, check `get_personal_settings` for `sendingAddresses` and `mailboxStatus`. On self-managed sales compare the configured [personal route](../../../lib/integrations/imap/connections.ts), the address used to sign in and the verification status. The address used on a particular email can also depend on the sale and message type. Owners check a business or client sender separately with Business administration.
- [x] `stopSending` on one personal IMAP inbox with sending enabled uses the same [off switch](../../../lib/services/mcp-mailbox-sync.ts) after signed-in approval. The inbox stays connected. The preferred address clears only when it matches. A verified domain can still send. Enabling uses the saved provider password and sends a test. Keep that, connection, repair and verification in TSP. The new page links contain no secrets.
- [x] Local checks passed for 145 mailbox, 130 client inbox, 131 account setup, 46 end-to-end, 448 general, 284 database and 199 acceptance checks. All 1,082 tests in 127 suites passed. Two signed-in Chromium scenarios passed after restarting the unresponsive local test server with a fresh cache. A work inbox changed once, incoming mail stayed connected and the fallback matched. A change to domain verification stopped an older approval. TypeScript passed. Stripe.js was unavailable. No messages went to a provider and no payments were processed.
- [x] **Help impact** W085 and W104 finish, W087 and W102 start. [Four private proposals](../../../prisma/migrations/20270101210000_help_mcp_personal_sender/migration.sql) keep the account and business audiences separate. No publication.
- [ ] Verify client-specific senders and the handoff in both hosted clients. W085, W087 and W102 stay partial. The IMAP sending route now has a related operation for turning off sending only.

### Portal defaults and client views

- [x] [Contact timing](https://github.com/ellis-askey/sales-progressor/commit/0d1a6d27) matched GitHub. W090 and W101. With Business administration use `get_business_settings` without a section for the [organisation defaults](../../../lib/services/mcp-business-settings.ts), invitation settings and a link to the signed-in page. Opening or regenerating a private example stays in TSP. The assistant receives no preview or client token. Review one change at a time. An invitation rule only applies to future events. The agency email explanation control is unavailable while TSP has disabled that feature.
- [x] On an eligible file, `get_automation_state` with `view: "clientSettings"` shows the [defaults used for that sale](../../../lib/services/mcp-file-settings.ts). Compare these to [the portal](../../../lib/services/portal.ts). Key dates have independent buyer and seller choices. Costs apply to buyers before completion, with a price. Changing the progress figure leaves the step list in place. A welcome is for the first visit. Availability of a setting does not show that a client has used it.
- [x] Local checks passed for 149 client and portal settings, 46 end-to-end, 448 general, 284 database, 198 acceptance, 1,067 tests in 125 suites and both signed-in Chromium scenarios. A changed portal default or a disabled feature blocked review and saving. A director changed one setting in chat and the signed-in TSP page matched. TypeScript passed after regenerating a malformed local Next.js validator. An aborted request and unavailable Stripe.js appeared in the isolated browser log. No real payments or client messages.
- [x] **Help impact** W090 and W101 finish. [Two private proposals](../../../prisma/migrations/20270101203000_help_mcp_portal_defaults/migration.sql) preserve separate director and owner access. No publication.
- [ ] Verify on the integrated build and both hosted clients. The [existing label discrepancy](#client-settings-verification) in the TSP drawer on externally managed files remains open. No change made to TSP’s display.

### Why a client is due contact

- [x] [Enquiry progress](https://github.com/ellis-askey/sales-progressor/commit/4c6da7f0) matched GitHub. W058. Use `get_client_care` with a single sale and the Everyone view. Each current side shows the [reason for the deadline](../../../lib/services/mcp-care.ts), its last personal contact and up to 20 recent signals. The full queue stays compact. These are the [Client Care classifications](../../../components/focus/client-care/care.ts) already used by TSP, including the most recent personal event when the timeline is busy.
- [x] A voicemail left for a client counts. An internal missed call, automation, incoming contact and failed email do not count. A failed email can move the date back to the preceding personal contact. An attempt can have a separate retry date. A true pause survives a call. Dates use the existing working-day calendar and the side’s own arrangement. The explanation omits message text, email subject, staff details, provider references and private notes. No contact, message, reminder or plan is changed by reading.
- [x] [Pilot](../../../scripts/mcp-pilot-verify.ts) passed 138 checks with `--care-timing`, including former buyers, calls with both buyers, unanswered attempts, deferred dates, pauses, inbound and automatic portal messages and a later email failure. Compared a logged email, provider acceptance, delivery and opening separately. Checked read-only and hidden files, the busy history limit and exclusion of private text. Also passed 46 HTTP, 448 general, 284 canonical, 197 local acceptance, 1,019 tests across 123 suites, both signed-in Chromium cases, TypeScript and the Help gate. Some checks overlap. The browser logged an unavailable Stripe script and three aborted requests between template and team actions. No real mailbox, payment or hosted client involved.
- [x] **Help impact** W058 finish. [Private proposal](../../../prisma/migrations/20270101200000_help_mcp_care_timing/migration.sql) explains what counts and how to distinguish an attempt from a voicemail. No publication.
- [ ] Recheck with the Client Care history on the integrated file in both hosted clients. Recorded delivery alone does not establish that a client read an email.

### Enquiry replies and satisfaction

- [x] [Referral fees](https://github.com/ellis-askey/sales-progressor/commit/d5294a4e) matched GitHub. W055. A professional with file editing access can use `manage_enquiry` to [record replies or further questions](../../../lib/services/mcp-enquiry-progress.ts). The signed-in review lists both sides, the current clients, their separate portal wording, any promised date and the internal note. No email. The note stays private. An installed device may get an alert when delivery is live. In test mode the tracker changes but both the portal update and alert are held.
- [x] A partial reply stays with the seller’s solicitor and keeps the promised date. Full replies move to the buyer’s solicitor. Further questions go back to the seller’s solicitor. These three actions restart the clock and clear escalation. Correcting the side or recording that the solicitors spoke keeps the escalation clock and does not alert clients. A [separate milestone decision](../../../lib/mcp/repo/canonical-write.ts) checks the prerequisites before closing both sides. A fresh reply or changed promise invalidates an old review. Dates, access, buyer and connection are checked again.
- [x] [Pilot](../../../scripts/mcp-pilot-verify.ts) passed 140 checks with `--enquiry-progress`, 163 with `--enquiry-actions` and 448 on the general run. These include overlapping setup. [Integration tests](../../../__tests__/mcp/chase-steps.int.test.ts) passed all 22 against an isolated database with simulated notifications. The first run held the messages by configuration, so six delivery assertions failed. The repeat with mocked delivery matched native wording for each side, excluded past buyers and private notes, refused changed links and recorded each event once under concurrent use. Also passed 46 HTTP, 284 canonical, 196 local acceptance, 1,000 tests in 121 suites, two signed-in Chromium cases, TypeScript and Help checks. Browser output included an unavailable Stripe script and an aborted request between the team note and personal task steps. No real client contact, payment or hosted assistant was tested.
- [x] **Help impact** W055 retry. [Private proposal](../../../prisma/migrations/20270101193000_help_mcp_enquiry_progress/migration.sql) distinguishes replies, internal corrections and satisfaction. No publication.
- [ ] Verify the combined build on the file, triage and both portals, then record independent hosted results. Device delivery needs its own evidence.

### Referral fees by side and buyer

- [x] [Portal invitations](https://github.com/ellis-askey/sales-progressor/commit/8a63391b) matched GitHub. W026. Select `solicitor`, `buyer_broker` or `onward_broker` in `get_referral`. The default remains the solicitor. `preview_amend_referral_fee` and `amend_referral_fee` use the [same referral services](../../../lib/services/mcp-referral-fees.ts) as the file. Existing selling fees have separate controls. Use the [director restriction](50-phase4-plan.md) for commercial figures in chat. A negotiator with sale access can still change the selling fee.
- [x] Match the legacy file values to the exact kind and current buyer round before changing a fee. The former solicitor lookup could return earlier rows for the same firm. The preview now uses TSP’s saved VAT setting (`inc` or `plus`), checks the person and firm, and shows the proposed status. Check again at review and save. The fee is entered in pounds and recorded in pence. A recorded zero differs from a cleared amount. No changes to the introduction, firm, VAT, charges, reminders or payment services. No retrospective edits to older files.
- [x] [Pilot](../../../scripts/mcp-pilot-verify.ts) --referral-fees passed 156 checks including a shared firm across buyers, role changes, two simultaneous submissions, stale amounts, demo firms, cash guards, completion, VAT, earning and receipt dates, clearing and zero. Both signed-in Chromium scenarios passed, including confirming the onward referral, reading it back and refusing reuse. Local runs passed 957 tests in 115 suites, 448 general, 46 HTTP, 283 canonical and 195 acceptance checks. TypeScript and Help gates passed. The development browser logged an aborted request between unrelated template and team checks, and could not load Stripe.js. No payment or live delivery was tested.
- [x] **Help impact** W026 finish. [Private proposal](../../../prisma/migrations/20270101190000_help_mcp_referral_fees/migration.sql) explains director review of each fee and receipt. Other users retain their existing file, billing and reporting permissions. No publication.
- [ ] **TSP comparison failed.** In a separate isolated run of `--referral-fees --compare-cash-referrals`, saving £120 for a cash buyer with PM5 marked not required and no receipt returned `earned 12000`. The [shared rule](../../../lib/services/referrals.ts) treats an unnecessary application as submitted. The [ledger decision](../referral-ledger/00-spec.md) ties earnings to submission. A founder decision is pending for TSP. The assistant blocks the conflicting new earning. Existing data was left alone.
- [ ] Recheck each side on the integrated file and in both hosted clients. Do not infer the side of an unmatched or ambiguous legacy firm. Use TSP to set the initial referral.

### Portal invitations and resends

- [x] [Directory](https://github.com/ellis-askey/sales-progressor/commit/b7a41a66) matched GitHub. W032. Add a missing client separately, then review the exact property, side, current person and invitation in TSP. Use `preview_invite_to_portal` and `invite_to_portal` with the same saleRef, contactRef and action. A resend reuses the current link. Resetting access needs its own separate approval. The expiry of an approval is separate from the validity of a client's private link.
- [x] The [invitation service](../../../lib/services/mcp-invite.ts) rechecks access, the current buyer, recipient, portal eligibility, bounce and opt-out, as well as the message, delivery setting and private link. The signed-in review, execution and handoff use the same message. The [app’s send path](../../../lib/services/portal-invite.ts) can return a failed result. The assistant now checks it and reports missing history separately. Never treat a replay, failed send or delivery hold as an accepted email. Receipt remains unconfirmed.
- [x] [Pilot](../../../scripts/mcp-pilot-verify.ts) --portal-invitation passed 139 checks. [Provider tests](../../../__tests__/mcp/portal-invitation.test.ts) used a test double to exercise failure, late message and delivery changes, missing history and acceptance. Passed 950 tests in 114 suites, 448 general, 46 HTTP, 283 canonical, 194 acceptance checks and two signed-in Chromium scenarios including a held resend and duplicate refusal. TypeScript and Help gates passed. Stripe.js was unavailable. A development hydration warning in Canonical pointed to AgencySetup’s LinkExpiry. The browser rerendered and the assertions passed.
- [x] **Help impact** W032 finish. [Private proposal](../../../prisma/migrations/20270101183000_help_mcp_portal_invitations/migration.sql) explains separate steps, fresh review, failed and held outcomes, resend and link reset. Reviewed W025, W029, W114, chain invitations and native invitation actions. No publication or change to the native invitation defaults.
- [ ] Recheck the live provider, integrated invitation list and both hosted clients. The held test used synthetic contacts only.

### Adding professionals and correcting solicitor details

- [x] [Auto emails](https://github.com/ellis-askey/sales-progressor/commit/0a591896) matched GitHub. W025 and W074. [Search](../../../lib/mcp/repo/canonical-professional.ts) first. On a permitted file with write access, use `preview_contact_change` and `manage_contact` with directory, transactionId and the same request. The signed-in review names the property, firm and person. Confirm one change at a time. No message, appointment, recommendation or referral fee follows from this decision.
- [x] `new_firm` can include a first contact. Use `add_handler` for an existing firm. The [directory](../../../lib/services/mcp-professional-directory.ts) is shared. Use business details suitable for other TSP users. A solicitor needs a direct phone and email. A broker can be added by name. A duplicate name needs checking in TSP. Find the existing row before trying again. An agency can give a new solicitor an assistant CC that stays private to that agency. A progressor must use the private correction after assignment for that CC.
- [x] `agency_details` is a separate decision about a solicitor already appointed to the named side. An agency editor or an eligible progressor on an outsourced sale acts for the agency that owns the file. Check the consequences across that agency's files before accepting. A null value clears that variation and restores the shared value. The [solicitor's own CC](../../../lib/services/solicitor-cc.ts) takes priority. A conflicting request stops the whole edit. No credentials, approval of a future change or new database grants.
- [x] [Phase 3 decision 6](45-phase3-plan.md) limited the first release to assigning existing professionals. Later partner preferences already supported adding shared professionals. The [broker model](../mortgage-advisor-portal/scope.md) and live schema distinguish shared firms from agency preferences. The new file review discloses that distinction. No change to older records or to TSP’s own picker.
- [x] The [database pilot](../../../scripts/mcp-pilot-verify.ts) passed 141 checks with `--professional-directory`. Concurrent submissions with one negotiator approval created one firm and one adviser. Covered changed firms, exact field binding, duplicate and demo entries, missing details, inherited values, CC priority, agency isolation, an assigned progressor and reassignment. Both signed-in Chromium scenarios passed. The signed-in director saw the shared and private fields, approved once and found the new handler without exposing the private address. Stripe.js remained unavailable locally. All 943 tests in 112 suites, 46 HTTP, 448 general pilot, 282 canonical, 193 local acceptance and TypeScript checks passed.
- [x] **Help impact** W025 retry and W074 finish. [Private proposal](../../../prisma/migrations/20270101180000_help_mcp_professional_contacts/migration.sql) distinguishes shared entries, private agency settings and separate assignment. Checked W075, W114, existing contact changes, the shared consent renderer and overlapping review paths. No publication.
- [ ] Recheck real client discovery, removal of a professional from a sale, lack of access after reassignment, concurrent changes, lookup under different roles and private CC handling on the integrated branch and in each hosted client.

### Auto emails by file and delivery

- [x] [Analytics](https://github.com/ellis-askey/sales-progressor/commit/936452d5) matched GitHub. W068 and W073. Use `get_email_activity` with files, an optional saleRef or address search and the problems window. Read the file status, opt-out, next queued time, queue size and issues separately. The opt-out check flags a whole side without a subscribed email and stays unknown on paused files and files missing an address. Check the individual recipient before sending. The [Files service](../../../lib/services/automated-emails-coverage.ts) uses permitted active files only. No photos are signed. The page cannot establish that an individual message will go out.
- [x] Ask for insights with 7, 30 or 90 days. [Chase performance and delivery](../../../lib/services/automated-emails-analytics.ts) keep the same periods and current-buyer rules as TSP, with the connector’s stricter limits. The number of client chase emails sent and the delivery figures follow the chosen period. Client chase outcomes cover all dates for the current sale. A bundle counts once in the health figures. Unknown receipt stays unknown. Counts use the same volume limits as TSP.
- [x] For a missed chase, check the individual sale in `get_automation_state`, the Files view, history and problems. A file-wide pause stops an active chase even when the queue shows a planned time. Unlinked and former buyers cannot supply a missing current address. Staff mail and suppressed messages cannot establish a client send. The platform job log stays restricted. Use signed-in TSP for [CSV](../../../app/api/agent/automated-emails/export/route.ts).
- [x] [Pilot](../../../scripts/mcp-pilot-verify.ts) passed 155 checks with `--auto-overview`. Compared three periods, one unresolved and one completed step, grouped messages, missing receipts, a bounce, an active queue during a pause, consent, previous buyers, an assigned negotiator and loss of file access. Both signed-in Chromium scenarios passed. The file count matched the signed-in CSV. On the first run the development server listed 276 of 331 API routes and returned 404 for invoices. Regenerated the route types and checked both invoice permissions again. Stripe.js was unavailable locally. The 924 tests in 109 suites, 46 HTTP, 448 general pilot, 282 canonical, 192 acceptance and TypeScript checks passed. No external delivery.
- [x] **Help impact** W068 start, W073 finish. [Private proposal](../../../prisma/migrations/20270101173000_help_mcp_insights/migration.sql) separates pausing, queue status, delivery events and periods. No publication, sending change or new access. Checked W070 retry, W114 consent, authenticated pages, registry and migration.
- [ ] Recheck missing updates for other schedules, the deployed exports, high-volume caps and two hosted assistants after independent review.

### Reporting periods and team figures

- [x] [Email designs](https://github.com/ellis-askey/sales-progressor/commit/cbc69a09) matched GitHub. W076. Ask `get_reporting` for view analytics and week, month, year or all. [Analytics](../../../components/agent/AnalyticsClientShell.tsx) and [the connector](../../../lib/services/mcp-analytics.ts) group sales by submission date and count their current outcomes. An exchange in January on a December submission contributes to January’s average speed. The forecast follows expected exchanges this month. A missing price or fee stays separate from a recorded zero. Times use UK calendar dates.
- [x] Use salesTeam for the person agreeing each file, progressionTeam for the person assigned. Choose month, year or all separately. One person alone does not make a board. Only the sales board provides the member filter for Analytics. Active or pipeline figures stay independent of the board period. Agency fee figures include VAT. The new Analytics view withholds agency fees for progressors. Review the earlier [fee comparison](#completion-diary-and-performance) separately.
- [x] Only agency directors can ask for solicitorReferrals and brokerReferrals. [Both reports](../../../lib/services/analytics.ts) show expected and received income excluding VAT. Buyer and onward broker referrals for the same firm combine. The connector narrows each set of files by the current grant, TSP view and live access. Changing a role or assignment can remove a file from a total. Use the signed-in Analytics page for [Export CSV](../../../app/api/agent/analytics-export/route.ts). No file or download credentials in chat.
- [x] [Database pilot](../../../scripts/mcp-pilot-verify.ts) passed 130 checks with `--analytics`. Both signed-in Chromium scenarios passed, including comparison with the director’s Analytics export and refusal of the same referral and export access for an owner. First runs lost a bell response during navigation and then missed a menu while Canonical reloaded. Isolated the Analytics page and allowed reopening just the simulated invoice menu. The successful rerun still logged a cancelled request and unavailable Stripe.js. External services stayed off. The 914 tests in 108 suites, 46 HTTP, 448 pilot, 282 canonical and 191 acceptance checks passed. TypeScript passed after regenerating a damaged development route file.
- [x] **Help impact** W076 start. [Private proposal](../../../prisma/migrations/20270101170000_help_mcp_analytics/migration.sql) explains dates, missing values, team boards, the director audience and export. No change to native screens or the Files forecast. Reviewed overlapping W043, W075 and W114 instructions, registry and migration.
- [ ] Compare with integrated Analytics, including smaller panels and chart intervals, on the same view. Verify membership, personal view, period, VAT and missing data in both hosted assistants. Owner review remains outstanding.

### Email Studio designs

- [x] [Chase example](https://github.com/ellis-askey/sales-progressor/commit/20f96295) matched GitHub. W089, W095, W100 and W102. Ask `get_business_settings` section emailDesign with Business administration. For a specific managed client add clientRef. [Agency directors](../../../app/api/agent/agency-logo/route.ts) can manage their own agency. An enabled owner can manage their [business default](../../../app/api/agent/settings/email-theme/route.ts) or a [client agency they set up](../../../app/api/agent/clients/[agencyId]/logo/route.ts). An independent agency controls its own branding. A client-specific design takes precedence.
- [x] Use the returned target and version with `preview_change_business_settings` and `change_business_settings`, operation emailDesign. [The service](../../../lib/services/mcp-email-design.ts) checks current permissions, the same client relationship, design and logo. A look replaces the whole theme. Change individual choices, clear an override, reset the theme or adjust a saved logo. Approval names the target and lists the changes. Files, private paths and external URLs stay out of chat.
- [x] Test one milestone update, invitation or completion sample, with an optional unsaved change. Review the fixed [sample](../../../lib/email/studio-render.ts), organisation and account address in TSP. One signed decision per test. A design test can only go to your own account and never saves anything. A save never sends a message. Keep the test separate from verification and receipt.
- [x] The [database pilot](../../../scripts/mcp-pilot-verify.ts) passed 133 checks with `--email-design`. Both signed-in Chromium scenarios passed. TSP reset the agency design, the owner reviewed a held sample and the independent client stayed protected. The wider run logged a mismatch between page and browser text and unavailable Stripe.js. Billing was simulated. TypeScript, 878 focused tests, 46 HTTP, 448 general, 282 canonical and 190 local acceptance checks passed.
- [x] **Help impact** W089, W095 and W100 finish, W102 start. [Private proposal](../../../prisma/migrations/20270101163000_help_email_design/migration.sql). Checked settings, reusable templates, W114 consent, shared approval paths and the registry. No change to wording or normal delivery. No publication.
- [ ] Independent review, owner approval of guidance, real designated test inboxes, image paths and both hosted clients remain open.


### Example for one chase step

- [x] [Workflow reconciliation](https://github.com/ellis-askey/sales-progressor/commit/8e48e485) matched GitHub. W089 and W100. As a director or enabled progression owner with Business administration, read automation.rules with `get_business_settings`. Ask for section chaseExample with one listed milestoneCode. The [sample](../../../lib/services/mcp-chase-example.ts) uses TSP’s [chase generator](../../../lib/email/client-chase-digest.ts), the appropriate side, current wording and the same fictional recipient and address as [Chasing](../../../lib/email/client-chase-preview.ts).
- [x] The example shows the organisation and step switches separately. You can see the wording when a switch is off. It does not predict a send, open a live file, change a reminder or return an actual link. Check branding in TSP. Custom text remains untrusted. Unsafe content is withheld.
- [x] The [database checks](../../../scripts/mcp-pilot-verify.ts) passed 127 with `--chase-example`. The Chromium comparison matched the sample against the signed-in route. Both signed-in Chromium scenarios passed. The browser reported Stripe.js unavailable and one aborted request. Billing was simulated. TypeScript, 872 focused tests, 46 HTTP, 448 general, 282 canonical and 189 local acceptance checks passed.
- [x] **Help impact** W089 and W100 finish. [Private proposal](../../../prisma/migrations/20270101160000_help_chase_example/migration.sql) describes a single sample and checking pauses separately. Existing settings, timing, copy, consent and customer emails unchanged.
- [ ] Independent review, integrated branding comparison, both hosted clients and owner review of private guidance remain open.

### Main actions with local results

The initial count of 47 direct operations left 23 rows marked partial after local tests had demonstrated their main action. This correction records the specific result and the limit of the evidence. Follow each ID in the [guide checklist](#guide-checklist) for the tests and open cases. Keep a row partial when only an associated action or a separate setup screen is available. Approval in TSP is part of the workflow. A test hold proves no delivery.

| Guide | Observed locally |
| --- | --- |
| W013 | Read the menu and page counts. A changed list blocks an outdated clear request. Losing access to a file hides its alerts. |
| W016 | Create a self-managed file with both pairs of contacts and check price and milestones. Changed contact details and replay cannot create another sale. |
| W017 | Create an outsourced sale for a linked client. Check ownership and one fee. A duplicate is refused, and the introduction is held. |
| W020 | Bring a self-managed sale and its dated history into an enabled agency. Refuse missing prerequisites and keep invitations off. |
| W025 | Save a changed contact and a named solicitor. Reject a different firm, demo entry or reassignment after approval. |
| W029 | Review a replacement separately. Check the new buyer and retained seller data. Refuse old buyers as email recipients. |
| W030 | Save notes independently and finish the buyer call once. A changed buyer invalidates the approval. |
| W031 | Review a sticky note edit on the selected file. An agent who cannot open the file is refused. A separate email request records a test hold. |
| W036 | Confirm an eligible seller milestone. Check its date and reminder. A missing prerequisite leaves it pending. |
| W044 | Start a new chain on an accessible sale and locate its positions. A non-participating agency cannot add to it. |
| W045 | Add a branch and reorder an unshared chain. A claimed chain blocks the move. A shared removal requires approval. |
| W050 | Clear the selected task on a confirmed step. A missing, altered or already closed task cannot use that decision. |
| W052 | Start a reminder and record a manual chase once. Reuse does not advance the count twice. No email is claimed. |
| W056 | Log a solicitor chase and defer the next reminder. A foreign sale is refused. A delay does not confirm replies. |
| W067 | Schedule a message and check thread headers for a reply. Changing a recipient invalidates review. Only the sender can cancel. |
| W068 | Search history and problems by recipient. Count a digest once. Losing the file removes the result. |
| W070 | Send now with one simulated handoff. Check the count and follow-up. Block paused or changed recipients and late cancellation. |
| W071 | Pause and resume one contact, one side or a whole file. Check that restoring the file leaves an individual pause intact. |
| W072 | File a message or thread after reviewing the destination. A changed message or reassignment prevents filing. Repeat creates no copy. |
| W075 | Change a preferred broker and a recommended solicitor. Check shared handlers. A different agency cannot see private case notes. |
| W094 | Change a managed client’s main contact and colleague access. Protect independent rosters and setup that has since completed. |
| W095 | Set client rates and verify a previous agreement stays intact. Losing the client link blocks changes. |
| W099 | Review one eligible client invoice for issue or a copy. Check the ledger and refuse duplicate issue, another business and payment on a void invoice. |

**Help impact** Only the audit trail and its tests changed. The [mailbox check](https://github.com/ellis-askey/sales-progressor/commit/ec15166a) matched GitHub. The correction leaves product instructions, approvals and permissions unchanged.

### Checking a connected inbox

- [x] [Personal and client inbox status](https://github.com/ellis-askey/sales-progressor/commit/54bc28ed) matched GitHub. Its last browser rerun duplicated temporary Next.js route declarations. The pre-commit hook warned about the generated files. Regenerated them from the unchanged source and TypeScript passed.
- [x] W072, W085 and W104. Use Personal settings and write permission. Read mailboxStatus first. The [assistant](../../../lib/services/mcp-mailbox-sync.ts) can preview syncInbox for one of your own connected filing addresses. Review the address, provider, sent-mail setting, any AI suggestions, filing and external access in TSP. No outreach account, client-specific mailbox, arbitrary address, reconnect flow or password. Each approval is for one check. A test hold means no check took place.
- [x] [TSP handles credentials](../../../lib/integrations/mail/checked-sync.ts) and uses the regular [IMAP](../../../lib/integrations/imap/sync.ts) and [Outlook](../../../lib/integrations/outlook/sync.ts) sync. Existing sessions keep their own scope. Assistant checks use current MCP file access, including for folder and thread matches. Recheck the connection and access before [filing](../../../lib/integrations/mail/ingest.ts), attachments and possible Needs filing matches. A successful result returns counts only. Unmatched mail can include items with no candidate. An interrupted check can leave some messages filed. Inspect TSP before any retry.
- [x] [Local database](../../../scripts/mcp-pilot-verify.ts) passed 137 checks with `--check-mail` after separating schema and read-only refusals in the test. Rechecked wrong accounts, repurposed connection, stale and concurrent approvals. The real matcher saved a single eligible email, deduplicated its repeat and skipped another agent’s file. Reassignment immediately before storage stopped a new message. [Provider tests](../../../__tests__/mcp/mailbox-sync.test.ts) simulate fetching, check both cursors and return no content. Both signed-in Chromium scenarios passed including the named review, held result and replay refusal. Stripe.js unavailable locally, billing simulated. TypeScript passed after regenerating Next.js temporary route declarations. Passed 797 focused, 46 HTTP, 448 general, 282 canonical and 188 local acceptance checks.
- [x] **Help impact** W072, W085 and W104 finish. [Private proposal](../../../prisma/migrations/20270101153000_help_checked_sync/migration.sql) explains filing and an uncertain result. Shared approval and account files checked including W031 and W114. No publication.
- [ ] Independent review and real test mailboxes on an approved build, including token refresh, lost access during provider calls, attachments, interrupted checks and both hosted assistants.

### Client reply inbox

- [x] [Signed-in billing](https://github.com/ellis-askey/sales-progressor/commit/2e16d59d) matched GitHub. W085, W095 and W104. Ask `get_personal_settings` for mailboxStatus. [Regular IMAP](../../../app/api/integrations/imap/connect/route.ts) and [Outlook](../../../app/api/integrations/outlook/callback/route.ts) connections created with no client agency were missing for agency members. The [personal list](../../../lib/services/mcp-account-setup.ts) now includes these and older connections pinned to the member’s own agency. Excludes outreach, other users and other agency mailboxes.
- [x] For an active client, a progression business owner with both Business administration and Personal settings can request `get_business_settings` section clientInbox with clientRef. Compare [the client card](../../../components/progression/ClientInboundSection.tsx) and [owner-specific checks](../../../lib/services/mcp-client-inbox.ts) against the [inbound route](../../../app/api/agent/clients/[agencyId]/inbound/route.ts). Newer provider wins, Outlook on a tie. Ambiguous records need inspection in TSP. Separate sender match, last sync, errors and reconnect flag. No mailbox contents, other owners, credentials or raw error messages.
- [x] [Database checks](../../../scripts/mcp-pilot-verify.ts) passed 130 with `--client-inbox` and 131 with `--account-setup`. Includes normal unpinned inboxes, separate roles, both opt-ins, ambiguity, sender mismatch, removal, revocation and lost ownership. The two signed-in Chromium scenarios compared the personal and client settings with TSP. A Windows cleanup failure occurred after both scenarios passed. The server had exited. Verify that condition and still fail for a running server. Both scenarios and cleanup passed on rerun. Stripe.js unavailable locally and billing simulated. TypeScript, 781 focused tests, 448 general, 46 HTTP, 282 canonical and 187 acceptance checks passed.
- [x] **Help impact** W085, W095 and W104 finish. [Private proposal](../../../prisma/migrations/20270101150000_help_client_reply_inbox/migration.sql) explains personal and client status and reconnecting. Checked W114 and shared account and sender instructions. No new grant, default access or publication.
- [ ] Independent review, signed provider repair and hosted staging checks in both clients remain open.

### Signed-in billing pages

- [x] [Email a client invoice](https://github.com/ellis-askey/sales-progressor/commit/b32bde6a) matched GitHub. W082, W097, W098 and W099. Offer the user the [signed-in page](../../../lib/mcp/billing-navigation.ts) from the permitted response. Do not fetch a billing document on their behalf. PDFs can contain private payment instructions. The user reviews terms and accepts them in TSP. VAT, payment details, prices on documents, account changes and uploads remain subject to their existing TSP controls.
- [x] [Agency directors](../../../lib/mcp/repo/canonical-business.ts) can page through older records with `get_billing` using nextOffset. Each outstanding amount covers the displayed issued records only. The page lists issued, paid and failed bills. Check inInvoiceHistory. With Business administration use `get_business_settings` section agencyBilling. Check current.previewAvailable for a billed sale, a trial exchange or pending credit. Follow openInTsp to Account → Billing.
- [x] A progression business owner gets Settings → Billing for their plan. Use Business administration and invoices for the client ledger. With clientRef the link opens the active client’s Sales or Fees & invoices tab. Use invoiceSettings for layout and vatInTsp for the business VAT page. These pages require a TSP session. [Navigation checks](../../../__tests__/mcp/billing-navigation.test.ts) cover destinations, both invoice tabs and invalid input.
- [x] Signed-in Chromium initially found the empty month correctly hides the preview. Added a credit-only fixture. Both browser scenarios passed. Opened synthetic director preview and history PDFs plus owner client and ledger PDFs in the authenticated test. Checked refusals across roles and agencies. Checked owner settings, VAT and plan page responses. Stripe.js unavailable locally and payments simulated. No agreement, payment, or tax setting changed.
- [x] [Pilot](../../../scripts/mcp-pilot-verify.ts) passed 140 agency billing and 145 client invoice checks. Includes historical pages, no double counts, the empty preview, current-month charges, a role change, recipient privacy and invoice approvals. Passed TypeScript, 734 focused tests, 46 HTTP, 448 general, 282 canonical and 186 local acceptance checks.
- [x] **Help impact** [Private draft](../../../prisma/migrations/20270101143000_help_billing_pages/migration.sql) for W082 start, W097 finish, W098 finish and W099 start. Inspected other account, client navigation, connector, ownership, billing and Help dependencies. Existing permissions unchanged. No publication.
- [ ] Independent review and hosted checks in Claude and ChatGPT on reviewed staging. Verify real terms, provider and payment flows separately in TSP.

### Email a client invoice

- [x] [Survey quote](https://github.com/ellis-askey/sales-progressor/commit/024eb201) matched GitHub. W099. Business owner with Business administration. Request `get_business_settings`, section invoices, with one active clientRef. For the offered issue or resend only, request `preview_change_business_settings` with sendClientInvoice, clientAgencyId and the returned version and delivery. Require write permission and a fresh signed-in review for each send. Use `change_business_settings` once with the same change. Only provider_accepted confirms acceptance and a saved ledger entry. Verify receipt separately. Check TSP after uncertainty and never automatically retry.
- [x] [Review](../../../lib/services/mcp-invoice-issue.ts) matches [AgencyInvoice](../../../components/progression/AgencyInvoice.tsx) first issue and [AgencyWorkspace](../../../components/progression/AgencyWorkspace.tsx) explicit copies of the current month. Check owner, grant, current link, original fee terms, billing point, director and complete [invoice](../../../lib/progression/client-invoice-review.ts). Refuse ambiguous or inactive recipients, changed addresses on issued bills, suppressed delivery, paid and void bills. A zero fee with a sale remains distinct from an empty month. No PDF, bank fields, document snapshot or VAT number in chat or approval.
- [x] The [shared sender](../../../lib/progression/client-invoice-send.ts) checks a reviewed request inside its period lock immediately before sending. The connector consumes approval first. It compares the document inputs and saved logo path, excluding fetched image bytes. A separate [test](../../../__tests__/mcp/invoice-issue.test.ts) covers recipient and document changes, lock contention, held delivery, provider failure, ledger uncertainty and native issue without a connector guard. Held sends never call the provider or update the ledger.
- [x] [Database pilot](../../../scripts/mcp-pilot-verify.ts) passed 145 checks with `--invoice-issue` and 132 with `--invoice-settings`. Includes replacing an address at the same price, changing private instructions, a revoked client relationship, a simultaneous duplicate, a separate copy against the original snapshot and restricted users. Signed-in Chromium confirmed £300 from the agreement even with £295 as the current default. Both scenarios passed with simulated billing. Stripe.js unavailable locally.
- [x] Passed TypeScript, 720 focused tests, 448 general, 46 HTTP, 282 canonical and 185 local acceptance checks. External mail, payments and live credentials disabled.
- [x] **Help impact** W099 start. [Private proposal](../../../prisma/migrations/20270101141000_help_invoice_issue/migration.sql) covers scope, recipient, copy, hold and checking the ledger. Reviewed shared account, schema, confirmation, sender, client and connection paths including W093 and W114. No navigation, account-grant or other guide instructions changed. No publication.
- [ ] Independent branch and Help review, real provider evidence and authorised staging in Claude and ChatGPT remain open.

### Survey quote form

- [x] [Team notes](https://github.com/ellis-askey/sales-progressor/commit/f6e606be) matched GitHub. W039. On an eligible TSP-managed sale, identify the current buyer using `get_sale_contacts`. Propose `preview_manage_sale_activity` with type surveyQuote and contactRef. Check the buyer, address, sender, replies and email text in TSP. Use `manage_sale_activity` with this precise request and approval once. Only provider_accepted confirms provider handoff. Verify receipt separately. Never resend on an unknown result.
- [x] [Email review](../../../lib/services/mcp-survey-quote.ts) uses the unchanged [TSP message](../../../lib/email/survey-quote-link.ts). Check grant, file scope, provider eligibility and active round. A sole eligible buyer, live private link, distinct address, email choices and platform switch must still match after approval. No raw link in chat, approval, assistant audit or new assistant history. Held means no queue, message or sent note.
- [ ] Founder decision pending on [older TSP-managed sales](../../../components/transaction/SidebarPanel.tsx). The [provider tests](../../../__tests__/survey/survey-providers.test.ts) include outsourced files without an explicit business. The sidebar uses the email bucket and hides this action there. Require both gates in the assistant. Existing TSP button eligibility, buyer selection and original history behaviour unchanged, including the private URL in native notes. Keep this open for release review.
- [x] [Pilot](../../../scripts/mcp-pilot-verify.ts) `--survey-quote` passed 148 checks. A changed address, link, buyer, hold, paused emails, ambiguous or shared recipient and disabled delivery closed the review. Concurrent requests produced one hold and no sent record. [Provider simulations](../../../__tests__/mcp/survey-quote.test.ts) covered suppression, missing acknowledgement, failed history and no retries.
- [x] Both signed-in Chromium scenarios passed. Confirmed the named recipient and hidden private link. Billing simulated and Stripe.js unavailable locally. Passed TypeScript, 707 focused tests, 448 general, 46 HTTP, 282 canonical and 184 local acceptance checks.
- [x] **Help impact** W039 start. [Private proposal](../../../prisma/migrations/20270101134500_help_survey_quote_link/migration.sql) explains the named buyer, private link, specific approval and delivery. Checked TSP message extraction, shared activity, provider gate, registry and migration. Unpublished.
- [ ] Independent review, staging and hosted checks.

### General note to the team

- [x] [Claim history](https://github.com/ellis-askey/sales-progressor/commit/72109af7) matched GitHub. W063. A director or negotiator with Personal settings can ask `get_personal_settings` for section taskRequests. When teamNote is present, check the team and person. Use operation taskRequest with handover type teamNote, its current version and message. Check the exact note and recipient in TSP for `preview_change_personal_settings` and approve `change_personal_settings` once.
- [x] [General notes](../../../lib/services/mcp-task-requests.ts) follow the general [Files button](../../../components/agent/AgentFlagButton.tsx). One named recipient, no file link, no alert or email. No suggested recipient when two companies are linked, the personal progressor conflicts with a company, or there is no active visible assignment for the destination. The legacy button checks active or on-hold files. The current task list checks active coverage when displaying an unlinked request. Require both. File-linked requests remain separate, with an alert. No file-specific caller of the old POST found in the current Files or Hub screens.
- [x] [Pilot](../../../scripts/mcp-pilot-verify.ts) `--team-note` passed 136 checks and `--task-requests` passed 135. Verified read access, exact recipient, competing saves, withdrawal of access or company, opt-in, author, older inbox and current task visibility. A combined browser fixture with two conflicting routes correctly hid the option. Retested with an active owner assignment.
- [x] Both signed-in Chromium scenarios passed with simulated billing and Stripe.js unavailable locally. A director confirmed a general note to the named owner. Passed TypeScript, 689 focused tests, 448 general, 46 HTTP, 282 canonical and 183 local acceptance checks.
- [x] **Help impact** W063 finish. [Private proposal](../../../prisma/migrations/20270101132000_help_team_notes/migration.sql) explains the recipient, effect and separate task request. Checked shared account, tasks, permissions and instructions, Help registry and migration. Unpublished.
- [ ] Independent review, staging and hosted checks.

### History after a claim

- [x] [Client import](https://github.com/ellis-askey/sales-progressor/commit/c5464b0d) matched GitHub. W023. A person claims the link in TSP. On a newly claimed sale, ask `get_sale_details` for view setup. Use claimHistory.version and the confirmed steps in prerequisite order with `preview_manage_sale_activity` and `manage_sale_activity` type claimHistory. Date can be null only for a confirmed event of unknown date. Review the names, paired events, dates and reminder effect in TSP.
- [x] [History](../../../lib/services/mcp-claimed-sale.ts) follows the [deferred picker](../../../components/transaction/ReconcileLaterAsync.tsx) and [carry-over](../chain-far-side/WALKTHROUGH.md). The assistant requires recorded claim metadata, active first round and zero completed steps. Device dismissal stays local. Suggestions show only the step and date. Omit suggestions on branches or withdrawals where position may be ambiguous. Never accept reports automatically. Each approved set commits together, closes the prompt and checks reminders. Existing live milestones, exchange and completion are separate.
- [x] [Pilot](../../../scripts/mcp-pilot-verify.ts) `--claim-history` passed 149 checks. Covered changed suggestions, anonymous sources, buyer change, reassignment, withdrawn link, holds, exchange, new progress, invalid dates, execution race, approval reuse, downstream unlock, timing exclusion and no outgoing message.
- [x] Both signed-in Chromium scenarios passed with simulated billing and Stripe.js unavailable locally. The director reviewed two historical steps on a claimed file, then the prompt closed. Passed TypeScript, 686 focused tests, 3 far-side tests, 448 general, 46 HTTP, 282 canonical and 182 local acceptance checks.
- [x] **Help impact** W023 finish. [Private proposal](../../../prisma/migrations/20270101125500_help_claim_history/migration.sql) covers the first step, suggestions and approval. Checked connected permissions, shared onward read, activity and setup, registry and migration. Unpublished.
- [ ] Independent review, staging and hosted checks.

### Client sale import

- [x] [Buyer follow-up](https://github.com/ellis-askey/sales-progressor/commit/144488ff) matched GitHub. W093 and W114. For an existing sale managed by a progression business, use `list_client_agencies` then `get_import_steps` with the clientAgencyId. Review the exact property, historical steps, dates, paired steps and charges with `preview_import_existing_sale`. After separate approval, `import_existing_sale` creates the sale once. Add people separately. No invitations. W020 remains the separate agency migration.
- [x] [Owner checks](../../../lib/services/mcp-client-import.ts) follow the narrower Clients screen access. The native action also accepts members. Require Business administration and sales write access to save. Recheck plan, active relationship, pricing and address at execution. The first import opens the business window for 48 hours. Exchange stays separate. [Historical steps](../../../lib/services/mcp-claim-history.ts) use the existing transition and unlock logic with the current buyer round. Unknown dates stay unknown.
- [x] [Pilot](../../../scripts/mcp-pilot-verify.ts) `--client-import` passed 160 checks including two approved imports competing for the same property, stale consent, expired window and a single business charge recorded at exchange. No real billing. `--sale-import` passed 145 agency checks. Signed-in Chromium verified first import and two historical steps.
- [ ] **Known prices**. Signed-in [comparison](../../../scripts/mcp-inapp-serve.ts) entered £425,000 on Clients → Sales → Bring in a sale. File and buyer round both stored 425000 pence (£4,250). Awaiting founder decision on new entries. Leave existing records alone. Only allow an explicitly unknown price on this assistant path. Never drop a known price.
- [x] Both signed-in Chromium scenarios passed with simulated billing and Stripe.js unavailable locally. Passed TypeScript, 686 focused, 448 general, 46 HTTP, 282 canonical and 181 local acceptance checks.
- [x] **Help impact** W093 and W114 finish. [Private proposals](../../../prisma/migrations/20270101123000_help_client_import/migration.sql) cover owner approval, the window, price limit and separate exchange. Checked shared approval, access, plan gate, latest Help registry and migration. Unpublished.
- [ ] Independent review, staging and hosted checks.

### Follow-up after a buyer change

- [x] [Joint buyers and memorandum](https://github.com/ellis-askey/sales-progressor/commit/c9a274ee) matched GitHub. W023 and W029 `get_sale_details` view setup includes relistSetup only for an active restarted sale before exchange. Check the current buyers. Use the current version in `preview_manage_sale_activity` and `manage_sale_activity` with type relistSetup. Set content for a setup note shared with professionals on this file or checkSellerOnward true to ask for manual chain setup, or both. Check the Hub and Activity. Clearing the Hub item requires its own approval.
- [x] [File setup](../../../lib/services/mcp-sale-setup.ts) follows the [setup note and prompt](../../../app/actions/transactions.ts) on an existing sale. Existing tools still review fees and tenure separately. A photo from an eligible draft can fill a blank photo. No bulk seller deletion, alteration of chain links or direct writes to staff assignment. Use named contact changes and file assignment separately. Revisit destructive seller replacement and conflicting assignment fields before claiming parity with every option.
- [x] [Pilot](../../../scripts/mcp-pilot-verify.ts) `--relist-setup` passed 136 checks. Neither client timeline contained the note. Verified access loss, stale buyer, wrong agency, no change after exchange, one note, one Hub prompt, no duplicate, no link edits or emails and separate approvals.
- [x] Both signed-in Chromium scenarios passed with simulated payments and Stripe.js unavailable locally. The director reviewed the note and chain reminder, then read File setup and Activity. Passed TypeScript, 677 focused, 448 general, 46 HTTP, 282 canonical and 180 local acceptance checks.
- [x] **Help impact** W023 and W029 finish. [Private proposals](../../../prisma/migrations/20270101120500_help_relist_follow_up/migration.sql) cover visibility and the manual reminder. Checked shared file, activity and setup handlers, registry and migration. Unpublished.
- [ ] Independent review, staging and hosted checks.

### Joint buyers and memorandum

- [x] [Replacement fees](https://github.com/ellis-askey/sales-progressor/commit/f51c94eb) matched GitHub. W018 W019 W029 use `get_sale_drafts` for the current draftRef and revision. With Personal settings and permission to make changes, explicitly request `fromDraft` on `preview_replace_buyer`, then `replace_buyer` once after a separate decision. Check the same first buyer including their contact details, other buyers, documents, photo, receipt choices and any details that will be lost. The rest of the draft and unsent invitations do not become file changes.
- [x] [New sale transfer](../../../lib/sale-intake/transfers.ts) and [buyer replacement](../../../lib/services/relist-transaction.ts) keep all these changes in one transaction for signed assistant reviews. Check the current draft’s author, workspace, eligible agency, version, contents, active sale access and property. Reject earlier drafts, contact clashes, foreign or missing attachments, undo papers and an existing photo in conflict. The browser’s separate transfer behaviour is unchanged. Joint buyers get distinct portal access. The listed documents stay at file level. Receipt decisions, reminder effects and the activity timestamp finish before commit. No file contents are read or sent to either assistant.
- [x] [Pilot](../../../scripts/mcp-pilot-verify.ts) `--replacement-draft` passed 148 checks, including two restarts on the same file by different roles. A missing receipt definition rolled back the approval, buyers, draft consumption and documents. Simulated storage listed objects only. Reviewed the named company representative, joint contacts, receipt sides, changed revision, disconnected client and historical round. The signed-in Chromium director created and edited the draft, approved transfer and verified the current contacts, consumed draft and previous buyer history.
- [x] TypeScript, 677 focused checks across 83 suites, 448 general, 46 HTTP, 282 canonical, 179 local acceptance and both signed-in browser scenarios passed. Stripe.js unavailable locally. Payments simulated. No external delivery.
- [x] **Help impact** W018 and W019 answer, W029 finish. [Private proposals](../../../prisma/migrations/20270101114500_help_replacement_draft/migration.sql) distinguish this transfer from sharing contents with a separate approval. Reviewed the shared approval, file, milestone and account paths and unmatched registry, migration and tests. Unpublished.
- [ ] The [standalone relist upload](../../../app/actions/transactions.ts) is mapped to this subset only. A fresh upload outside a saved draft stays in TSP. Post-restart setup, independent review, staging and hosted checks remain open.

### Replacement referrals

- [x] [Earlier drafts](https://github.com/ellis-askey/sales-progressor/commit/592c6bf8) matched GitHub. W026 W029 `preview_replace_buyer` names the people and selected firms. The [review](../../../lib/services/mcp-replacement.ts) now distinguishes retained buyer broker fees from pending and solicitor referrals under the [referral rules](../referral-ledger/00-spec.md#relist-behaviour-the-whole-point). The incoming buyer starts without referrals. Seller referrals stay. No additional payment or charge.
- [x] An eligible negotiator can still replace a buyer. The [TSP modal](../../../components/transaction/RelistFileModal.tsx) shows the earned amount from the existing server action. The MCP keeps its [stricter commercial permission](../../../lib/mcp/preview-disclosure.ts). Only directors of the file agency see the outgoing amount and VAT treatment or retained buyer broker figures with a historical roundRef on `get_buyer_history`. No agency notes, professional IDs or underlying referral records are returned.
- [x] [Approval access](../../../lib/mcp/http/review-access.ts) rebuilds the proposed change before display and decision. Check file, fees and demo flags again when executing. Lock existing referral records before consuming approval. [Pilot](../../../scripts/mcp-pilot-verify.ts) --replacement-fees passed 134 checks. Verified two changes on the same file, stale amount, newly recorded receipt, different role, duplicate execution, broker and solicitor demo handlers, changed firm, history, both seller referrals and pending fee removal.
- [x] Both signed-in Chromium scenarios passed, including the director’s earned fee and VAT review and the archived value. Stripe.js was unavailable locally. Passed 448 general, 46 HTTP, 282 canonical, 178 acceptance and 651 focused checks. TypeScript passed before and after the browser run.
- [x] **Help impact** W026 and W029 finish. [Private proposals](../../../prisma/migrations/20270101112500_help_replacement_referrals/migration.sql) explain retained fees and review. Checked shared approvals, professional checks, native service and modal, migration, tests and registry. Unpublished.
- [ ] Independent review, staging and hosted Claude and ChatGPT. Review transfer and post-relist steps separately.

### Earlier agency drafts

- [x] [Property information](https://github.com/ellis-askey/sales-progressor/commit/486ea232) matched GitHub. W018 `get_sale_drafts` with earlier true on list and detail is a separate view of the original agency drafts that the [New sale page](../../../app/agent/transactions/new/page.tsx) hands to the [notebook](../../../components/add-sale/notebook.js). Enabled New sale journey and Personal settings and drafts required. No entry through sales access or when New sale is switched off. Current drafts still use their notebook revision.
- [x] The [earlier draft service](../../../lib/services/mcp-earlier-drafts.ts) checks the ten most recently created for this user in this agency before hiding demo, imported, transferred, inaccessible and superseded records. A tie over the boundary is withheld. `preview_change_sale_draft` then `change_sale_draft` with draftRef and version support earlierProperty, earlierPerson and discardEarlier. Address, tenure, funding and price or one named person at a time. Use a fresh approval. A saved edit leaves the file a draft.
- [x] Existing people are updated in place. Adding a buyer uses the draft’s active first buyer record. Contact edits and permanent removal are restricted to simple drafts with no papers, chain links, portal access or history. Notes, fees, professional selections, messages and document contents are excluded from the returned data. The [creation and discard actions](../../../app/actions/transactions.ts) have partial counterparts. Creating drafts uses the new editor. Use TSP for remaining fields, documents, complex drafts and final submission.
- [x] [Pilot](../../../scripts/mcp-pilot-verify.ts) --earlier-drafts passed 133 checks. Verified different creator and agency, duplicate contact, buyer identity, version conflicts, two competing removals, late document and activity, newer notebook copy, a sale going live and the ten-draft limit during approval.
- [x] Both signed-in Chromium scenarios passed. The first test expected both entries on the home screen. Opening Your drafts confirmed the corrected address beside a new draft. Stripe.js unavailable locally. Passed 448 general, 46 HTTP, 282 canonical, 177 acceptance and 615 focused checks. TypeScript passed after regenerating duplicated local Next.js declarations.
- [x] **Help impact** W018 answer and W114 finish. [Private drafts](../../../prisma/migrations/20270101110500_help_earlier_drafts/migration.sql) distinguish the author’s earlier entries, newer saved copies and removal restrictions. Reviewed shared settings, current drafts, account gates, registry, test and migration changes. Unpublished.
- [ ] Independent review, staging and both hosted clients remain open.

### Property information

- [x] [Sale parties](https://github.com/ellis-askey/sales-progressor/commit/1d1c3580) and the [verified evidence checksum](https://github.com/ellis-askey/sales-progressor/commit/12e46937) matched GitHub.
- [x] W022 `get_sale_details` now offers propertyInformation and areaSales on an accessible file. The [reader](../../../lib/services/mcp-property-information.ts) returns agreed price in pence or a saved district count with its age. A stale count, unknown count and zero are distinct. One district at a time, 1–60 months, default 12. Agency map only, as in the [Files workspace](../../../components/transactions/FilesWorkspace.tsx). A district total alone cannot measure an agency’s share.
- [x] For an external query pass the returned lookup as change on `preview_manage_sale_activity`, review the property, identifiers and destinations then `manage_sale_activity`. No provider request on an ordinary read. A property needs a building number or name and a postcode. Prices paid are in pounds. Planning uses postcode coordinates. An apparent match, particularly a flat, needs checking. Link-outs stay in TSP. W018 uses propertyInformation on `preview_change_sale_draft` and `change_sale_draft` with the author’s current draftRef and revision. Only the price and energy registers. A lookup leaves the draft unchanged.
- [x] W025 view solicitorRecord uses the [same aggregate](../../../lib/services/solicitor-intel.ts) as the [solicitor card](../../../components/solicitors/SolicitorSection.tsx). Only firms on this file. No directory-wide report, demo firm or underlying sale data. The sample size follows the viewer’s role, rates need five resolved sales and stalled deals stay separate.
- [x] [Pilot](../../../scripts/mcp-pilot-verify.ts) --property-information passed 137 checks. Restricted reads, different grants, stale address and revision, one approval, no replay, wrong house, isolated provider failures, held requests and cache refresh. Public responses simulated. Real outbound lookups stay held on staging.
- [x] Signed-in Chromium verified all three separate lookup screens and held results. First run skipped the ledger scenario with its switch off. Both scenarios passed with the invoice switch enabled. Stripe.js unavailable locally.
- [x] **Help impact** W018 answer, W022 start, W025 start and W114 finish. [Private drafts](../../../prisma/migrations/20270101104500_help_property_information/migration.sql) cover provider review, approximate matches, the agency map and firm record. Shared settings, activity and sales actions, source routes, registry, tests and migration reviewed. Unpublished.
- [x] Passed 448 general, 46 HTTP, 282 canonical, 176 acceptance and 615 focused checks. TypeScript passed after regenerating local Next.js declarations.
- [ ] Independent review, staging and both hosted clients. Live service response times and address matches need separate authorised verification.

### Sale parties

- [x] [Service handover](https://github.com/ellis-askey/sales-progressor/commit/be92878e) matched GitHub. W024 and W030 use `get_handover` with section housing_association or buyer_position, then `preview_record_handover` and `record_handover` with the matching reviewRef. The [review](../../../lib/services/mcp-sale-parties.ts) lists changed fields. Only shared ownership files have an association. Internal progressors see names and contact availability only. No invitation. Omitted details stay unchanged.
- [x] The [Intro call control](../../../app/agent/transactions/[id]/page.tsx) limits agency introductions to self-managed files. Current principal buyers are named when checking first-time buyer and additional property answers. The [shared field rules](../../../lib/services/sale-party-details.ts) leave monetary inputs in TSP. No effect on offer, milestones, emails or completing the call. The counterpart for saveClientCostsAgentAction is limited to the two answers.
- [x] W025 select a current contact from `get_sale_contacts`, use `preview_contact_change` then `manage_contact` with action remove. Review the name, side, contact details and permanent loss of portal access. A fresh check locks the selected contact. Protect the last principal, former buyer, linked people, preferences, activity, messages, sessions and related history. A different buyer requires separate replacement approval.
- [x] [Pilot](../../../scripts/mcp-pilot-verify.ts) --sale-parties passed 142 checks including access loss, unchanged costs, stale answers, a late reply after approval and concurrent removal with one history entry. Both signed-in Chromium scenarios passed including separate approval and re-read for all three operations. Stripe.js unavailable in the isolated browser.
- [x] Passed 448 general, 46 HTTP, 282 canonical, 175 acceptance and 615 focused checks. TypeScript passed after regenerating duplicated local Next.js declarations. No generated files included.
- [ ] **Native comparison** --contact-removal-comparison confirmed [TSP removal](../../../lib/services/contacts.ts) took a made-up portal reply from one to zero. Founder decision requested for TSP. The assistant refused that removal. No customer records touched.
- [x] **Help impact** W024 finish, W025 start, W030 retry and W114 finish. [Private proposals](../../../prisma/migrations/20270101102500_help_sale_parties/migration.sql) describe the available changes and limits. Reviewed shared sale, call, access and approval dependencies, registry, tests and migration. Unpublished.
- [ ] Independent review, staging, Claude and ChatGPT checks remain open.

### Progression service changes

- [x] [Team assignments](https://github.com/ellis-askey/sales-progressor/commit/9fe9fe0a) matched GitHub. W027 is now direct for the main operation. [Roadmap part 5B](29-mcp-capability-roadmap.md#part-5--action-classification-item-4--reassessed-gates) deferred service switching beyond Phase 4 for separate review of consequences. This January workflow has its own eligibility, destination and price review.
- [x] Request `get_sale_tasks` with view serviceOptions, choose one returned selection, then `preview_assign_file` and `assign_file` with a fresh approval. The [service review](../../../lib/services/mcp-service-change.ts) checks active status, actor, current buyer, reachable parties, both named solicitors, live connections, fee agreement, new-file billing checks and the agency’s progression route. An eligible director can hand over. Only the managing external business owner can return the file. TSP intake remains subject to both gates. No payment instrument, setup, credentials or payment instruction is shared.
- [x] The [shared TSP write](../../../lib/services/sale-service-change.ts) records the service, timetable, assignment, company, fee timing and audit note. The [fee trigger](../../../prisma/migrations/20261216120000_client_assignment_terms/migration.sql) must capture the reviewed terms. Otherwise the assistant rolls back the whole change. The previous charge date remains on handback. No client emails or direct payment. Existing app behaviour is unchanged. The app readiness check receives all buyer rounds and the service write retains an existing assignee on outward transfer. The assistant checks current contacts and requires a separate clear before moving a sale with an in-house assignee.
- [x] [Pilot](../../../scripts/mcp-pilot-verify.ts) --service-handover passed 146 checks before and after installing the fee trigger on a disposable database. Covered no fee, two firms, stale terms, hidden buyer, disabled collection, overdue block, grace period, cross-grant refusal, simultaneous use, frozen terms after later fee changes, withdrawal of company access and three chase schedules. Both signed-in Chromium runs passed, including named handback and loss of file access. Stripe.js unavailable and an aborted request logged between cases.
- [x] Passed 143 assignment, 448 general, 46 HTTP, 174 acceptance and 615 focused checks. TypeScript passed after correcting the browser fixture type and regenerating a duplicated local Next.js declaration.
- [x] **Help impact** W027 and W114 finish. [Private proposals](../../../prisma/migrations/20270101100500_help_service_handover/migration.sql) cover director handover and owner return. Reviewed other linked creation, fee, contact, settings and timing steps, registry, migration and unmatched tests. No publication.
- [ ] Independent review, matching staging deployment, fee-trigger installation and hosted tests in Claude and ChatGPT. Verify accrual and invoice reconciliation in an authorised billing test environment.

### Team assignments

- [x] [Chain journeys](https://github.com/ellis-askey/sales-progressor/commit/9c09a659) matched GitHub. W080 `get_business_settings` with section pendingInvitations requires an agency director and Business administration. The [list](../../../lib/services/mcp-business-settings.ts) includes expired invitations awaiting action, orders both roles together and leaves out tokens, accepted and cancelled invitations. Send, resend, cancel, membership changes and accepting a link remain in TSP.
- [x] W027 and W096 `get_sale_tasks` with view fileAssignment lists eligible file owners separately from progressors. Choose the matching userRef on `preview_assign_file` and repeat after approval on `assign_file`. The [assignment review](../../../lib/services/mcp-file-assignment.ts) shows names and work email in TSP. A change to the choices, current people, sale, actor or permissions can invalidate it. Only the matching active team can take over. Current file access required. No demo, oversight or departed colleague. A phone alert for a new progressor follows the person’s settings. Delivery cannot be inferred. Clear removes the progressor and time, retaining the agency owner.
- [x] The [file page](../../../app/agent/transactions/[id]/layout.tsx) shows the change-owner control to directors on self-managed sales. The [approved in-house rules](../in-house-progression/00-spec.md) and [assignment service](../../../lib/services/file-assign.ts) also permit in-house negotiators. The existing server permission is unchanged. The [external team picker](../../../app/api/agency/users/route.ts) comparison covers eligible people for a sale. Platform users and broad staff directory access remain excluded.
- [x] [Pilot](../../../scripts/mcp-pilot-verify.ts) --team-assignments passed 143 checks. Verified agency, restricted negotiator, business owner and assigned member, invitation pagination, access loss, role removal, two competing saves, a different connection, private review invalidation and original agency attribution. Both signed-in Chromium scenarios passed after correcting a duplicate variable in the test. Confirmed TSP’s pending invitation response, named approval and saved owner. Stripe.js unavailable in the isolated run.
- [x] Passed 448 general, 46 HTTP, 282 canonical, 173 acceptance and 615 focused checks. TypeScript passed after regenerating duplicated local Next.js output. No generated files included.
- [x] **Help impact** W027 W080 W096 W114 finish. [Private proposals](../../../prisma/migrations/20270101094000_help_team_assignments/migration.sql) cover file changes, assignment access and director invitation status. Reviewed linked account and task actions, other approvals, registry, migration and unmatched tests. No publication.
- [ ] Independent review, staging, both hosted clients, native role visibility comparison and live delivery remain open.

### Chain journeys

- [x] [Group chain mail](https://github.com/ellis-askey/sales-progressor/commit/ea07a71a) matched GitHub. W044 now accepts journeysForSale alone on `get_chain_workspace`. [Journey lookup](../../../lib/services/mcp-chain-journeys.ts) checks the current file, chain and user before reading saved routes. Follows the household up each section and into a branch. Main positions count from the bottom. Chat omits postcodes, contact details and coordinates. Check for missing postcodes and same-postcode moves.
- [x] Give the returned lookup as change on `preview_manage_sale_activity` and `manage_sale_activity` with the same saleRef. Review missing postcodes and both services in TSP each time. On a live lookup only postcodes go to postcodes.io and coordinates to OpenRouteService. Check the connection, access, chain, postcodes and remaining lookups again after approval. [Existing map service](../../../lib/services/chain-routes.ts) keeps its app defaults. Distinguish saved driving miles and time from a straight-line estimate when routing is unavailable.
- [x] [Pilot](../../../scripts/mcp-pilot-verify.ts) passed 132 checks with --chain-journeys. The first runs missed a route cached in the opposite order. Fixed and retested both directions, including a postcode without commas or spaces. Also tested other agency, broken fork, old approval, changed postcode, simulated routing outage, cache reuse and held requests. No real locations shared. The first local browser run returned 404 on registration. Both signed-in Chromium cases passed on a fresh run, including review of the two missing postcodes and held lookup. Stripe.js unavailable locally. Initial 404 cause unconfirmed.
- [x] The active [chain drawer](../../../components/chain/ChainDrawer.tsx) manages individual links. Whole-chain delete and bulk patch are found only in unmounted ChainWidget implementations. Those handlers remain in TSP. Revisit if mounted. Reviewed [portal settings and costs](../../../app/actions/portal.ts) with consumer token and agent preview bypass, and [Other professionals](../../../app/actions/professionals.ts) with identical superadmin checks in OverviewPanel and server. Excluded these five actions. Professional handover costs remain open. Keep first-sale portal prompt dismissal with the actual form. Despite the telemetry comment on the [skip handler](../../../app/api/agent/portal-invite-skip/route.ts), the [new sale page](../../../app/agent/transactions/new/page.tsx) reads the count to hide that prompt.
- [x] Passed 448 general pilot, 46 HTTP, 172 acceptance and 615 focused checks. TypeScript passed after regenerating the duplicated tail of a local Next.js validator. No generated files included.
- [x] **Help impact** W044 and W114 finish. [Private proposals](../../../prisma/migrations/20270101092000_help_chain_journeys/migration.sql) for chain viewers and enabled professionals cover provider review, estimate types and positions. Reviewed linked guides, registry, migration and unmatched tests. No publication.
- [ ] Independent review, matching staging revision, Claude and ChatGPT with delivery held. Live provider outcomes require separate verification.

### Group chain messages

- [x] [Personal chain notices](https://github.com/ellis-askey/sales-progressor/commit/6524fd84) matched GitHub. W048 and W067 use TSP’s [shared chain draft](../../../lib/services/chain-email-draft.ts) for the street-line subject and people. Give `prepare_email` a chain choice and explicitly select shareLatest or omit progress with false. Review the returned compose.chain selection with individual To, Cc or Bcc references on `preview_email`. Only `send_email` after the signed-in approval can queue the message. It does not count as a chase. The [experimental question writer](../../../app/actions/chain-email.ts) is founder-only and remains excluded.
- [x] [Group email pilot](../../../scripts/mcp-pilot-verify.ts) passed 143 checks with --chain-composer. Only eligible agents and solicitors were offered. No raw addresses, searching client, current client listed as an agent, hidden staff, other team’s notes, demo person or wrong firm. A negotiator saw the companion solicitor once after gaining file access. Rechecked recipient, buyer, progress, opt-out, access, timing, changed content and approval. Intercept held the group email. Ordinary --compose-mail passed 142 checks. Both signed-in Chromium tests passed, including names and addresses privately reviewed with the exact update. Stripe.js was unavailable and a request reported aborted between browser scenarios. No diagnosis of that request yet.
- [ ] **TSP comparison** The original [summary](../../../lib/chain/share-summary.ts) included a previous buyer’s mortgage offer. TSP offered an applicant still searching and an address also held by a sale client as agents. The connector uses the current round, checks the agent and solicitor sources and excludes client addresses. Asked for a decision on the separate native composer. No change to its existing behaviour.
- [x] 615 focused tests, 448 general checks, 46 HTTP and 171 local acceptance checks passed. Counts overlap. Regenerated the duplicated local Next validator and TypeScript passed.
- [x] **Help impact** W048 finish, W067 start and W114 finish have [private proposals](../../../prisma/migrations/20270101084500_help_chain_composer/migration.sql). Checked the shared approval and email paths, registry, review files and unmatched migration. No publication.
- [ ] Verify group mail and scheduled delivery in both hosted clients after independent review.

### Personal chain notices

- [x] [Sale and agent searches](https://github.com/ellis-askey/sales-progressor/commit/6a85f756) matched GitHub. W028 and W046 now include [personal chain notices](../../../lib/services/mcp-chain-responses.ts). Use `get_chain_checkins` with notices true on the eligible file. Answer only the recipient’s current warning using `preview_manage_sale_activity` then `manage_sale_activity`. Dismissing a matched decline clears your own banner. It leaves the invitation and other warnings alone.
- [x] The [authenticated pilot](../../../scripts/mcp-pilot-verify.ts) with --chain-responses passed 146 checks. Tested another user, connection and buyer, simultaneous attempts, impossible dates, exchange, a later buyer found, a detached section and changed reminders. A wait creates one dated hold. A new search can pause indefinitely. Existing holds keep their date. A separate rollback checked the affected positions, both directions and the withdrawn boundary. Intercept created no neighbour messages or future wait emails.
- [x] The signed-in browser chose to continue without an onward purchase, kept the file active and removed the prompt with no mail. Both browser tests passed. The assistant withdrawal used the ordinary [status process](../../../lib/services/sale-status.ts) with a two-way cascade, no split and an approved response in the same transaction. Confirmed the hold and enquiry closed, the buyer reminder and pending task were cancelled and the chain snapshot was retained.
- [ ] **TSP comparison** Set MCP_COMPARE_CHAIN_WITHDRAWAL to 1 in the [isolated browser run](../../../scripts/mcp-inapp-serve.ts). The native [response route](../../../app/api/chains/notifications/[notificationId]/respond/route.ts) accepted the same withdrawal but left no withdrawal timestamp, one hold, one enquiry, two reminders and two tasks open. No messages queued. A lost purchase also uses the buyer loss reason for a new hold. The assistant shows the exact reason before saving. Founder decision requested on the existing buttons. Do not release without resolving this comparison.
- [x] TypeScript, 615 focused tests, 282 canonical integration checks, 448 wider pilot checks, 46 HTTP checks and 170 local acceptance checks passed. Counts overlap. Regenerated a duplicated local Next route declaration before TypeScript. Stripe.js remained unavailable offline. The earlier Canonical mismatch did not recur in this run.
- [x] **Help impact** W028 finish, W046 start and W114 finish have [private proposals](../../../prisma/migrations/20270101082000_help_chain_responses/migration.sql). Checked shared handlers, the registry, migration and unmatched review files. Existing unrelated actions retain their instructions. No publication.
- [ ] Verify in hosted Claude and ChatGPT after independent review.

### Matching sales and agents

- [x] The [private chain details branch](https://github.com/ellis-askey/sales-progressor/commit/15d4b926) matched GitHub. Its 448 general checks also passed. W044 and W045 now have [sales and agent searches](../../../lib/services/mcp-chain-choices.ts) through `get_chain_workspace` with choices.
- [x] In the [pilot](../../../scripts/mcp-pilot-verify.ts) --chain-choices passed 141 checks. An existing chain needs a saleRef, TSP visibility and other live files, excluding the chain itself. For New sale, use direction above or below and exclude any sales already chosen. Check the safe end, branch and every participating sale, including after access is revoked. These reads never move a sale. Final placement requires its own review.
- [x] Search for an agency or person by prefix. The latest entry per email wins and an optional agency sorts its people first. Exclude searching clients, private contacts on inaccessible chains and other agencies’ hidden details. Choose a named agent with savedChainAgent on `preview_manage_sale_activity`, then `manage_sale_activity`. Review the full replacement including any cleared number in TSP. Refuse a pending invite, active share link or changed contact. This never invites the agent.
- [x] Both [signed-in Chromium scenarios](../../../e2e/mcp-auth-roundtrip.spec.ts) passed. Chose the saved person, reviewed both email addresses privately and saw the new name on the next prepared chase without sending. 615 focused checks, 46 HTTP, 448 general and 169 local acceptance checks passed. Counts overlap. The separate Canonical iframe reported a text mismatch ending in AccountAccess, ContactAvatar and LinkExpiry. Stripe.js was unavailable in isolation. These diagnostics remain open.
- [x] **Help impact** W044 finish, W045 start and W114 finish have [private proposals](../../../prisma/migrations/20270101075000_help_chain_choices/migration.sql). Checked the shared reporting and activity handlers, unmatched registry, review files and migration. Other instructions and owner decisions are unchanged. No publication.
- [ ] Check in hosted Claude and ChatGPT after independent review.

### Search details, labels and solicitor notes

- [x] Chain email work and verified evidence checksum are on the [review branch](https://github.com/ellis-askey/sales-progressor/commit/c51b959e). W045, W046 and W048 involve separate checks for an address, a client looking for a property, an agent to invite and a private solicitor note.
- [x] `get_chain_checkins` with a single nodeRef returns [chain details](../../../lib/services/mcp-chain-details.ts). Use its version with `preview_manage_sale_activity` and `manage_sale_activity` for chainTags, chainSearch or removeSolicitorNote. The existing [TSP services](../../../lib/services/chain-intel.ts) apply title case, phone formatting, other field rules, ownership and side keys. Clearing the search contact separately avoids carrying a client over to an agent. The invitation now binds the address, agency, name and email as well as the invite state.
- [x] [Pilot](../../../scripts/mcp-pilot-verify.ts) --chain-details passed 146 checks, including another agency, hidden fields, duplicate edits, changes after review, a new agent, a buyer note removal retaining the seller and the other team and no sends. Corrected the test to require TSP’s +44 mobile format. Both signed-in Chromium scenarios passed. The [browser](../../../e2e/mcp-auth-roundtrip.spec.ts) saw two deduplicated labels before and after saving. There were unrelated Stripe.js and aborted-request diagnostics. 282 canonical checks, 615 focused tests, 46 HTTP and 168 local acceptance checks passed. Counts overlap.
- [x] **Help impact** W045 start, W046 start, W048 finish and W114 finish have [private proposals](../../../prisma/migrations/20270101072000_help_chain_details/migration.sql). Reviewed the registry, logs, migration, shared activity handlers and other invitation paths. Existing portal instructions are unchanged. No publication.
- [ ] Confirm in hosted Claude and ChatGPT after review. Before enabling real delivery check the native form when changing a searching client into an agent on a property.

### Chasing another agent in the chain

- [x] The [Hub branch](https://github.com/ellis-askey/sales-progressor/commit/c5ac92de) was verified on GitHub. W048 has separate rules for asking the immediate neighbour for a progress update and asking another sale whether it is ready to exchange.
- [x] Local comparison using fabricated sales and disabled delivery. Both original TSP sends returned success and set the chase time when the email switch blocked both messages. The log contained zero sends. The copy list included the previous buyer and a paused current buyer. With a reserved test recipient TSP also wrote two email logs. A founder decision on these TSP buttons is pending.
- [x] Use `prepare_email` with chainChase for a named immediate neighbour and optional available step or an exchange node. [The service](../../../lib/services/mcp-chain-agent-mail.ts) checks the current sale, active buyer round, shared checklist, side, agent visibility, access and copies. A link with no property can hold the searching client’s contact details and cannot be an agent recipient. Missing agents on editable properties use `preview_manage_chain_structure` and `manage_chain_structure`. A TSP draft and a send have separate `preview_email` and `send_email` approvals. Open a local email program from TSP. No automatic forwarding.
- [x] [Pilot](../../../scripts/mcp-pilot-verify.ts) --chain-agent-chases passed 174 checks, including both sides, previous buyer readiness, held and suppressed mail, changed recipients, scope, a claimed external link, six hours, separate generation with an intercepted model, disabling generation and withholding private output. Two live-path approvals reached the fake provider once. Provider uncertainty leaves the time unchanged and blocks further assistant attempts against that chase time. Check manually in TSP if the provider response is lost. No message left the machine.
- [x] Both signed-in Chromium scenarios passed locally. The [review](../../../e2e/mcp-auth-roundtrip.spec.ts) named the agent and seller only, then confirmed interception without recording a chase. The unrelated Stripe.js script could not load. Other local checks include 615 focused, 46 HTTP, 448 general and 167 acceptance checks. Totals overlap. Next generated duplicate route type tails after the browser run. Regenerated the ignored output and rechecked TypeScript.
- [x] **Help impact** W048 and W114 finish have [private proposals](../../../prisma/migrations/20270101065000_help_chain_agent_chases/migration.sql). Checked both shared handlers and unmatched registry, review files and migration. Other recipient workflows and the owner’s publish decision are unchanged.
- [ ] Hosted checks, real delivery review and the separate native comparison remain open.

### Hub diary and file follow-up

- [x] Automated wording is on the review branch at `e1835ca3`, including the verified Help evidence checksum. Use `get_work_queue` with lens hub. This [view](../../../lib/services/mcp-hub-follow-up.ts) returns the UK diary, attention items, provisional bookings, quiet files, stalled exchanges, mortgage expiry dates, chain prompts and relists. Owners can see files awaiting assignment. Limit the list to a saleRef or continue with nextOffset. The three 20-row lists use TSP’s own limits. A missing row does not establish that a file is ready or every Hub panel is clear.
- [x] Use the exact saleRef and change from a row with `preview_manage_sale_activity`. Check the audience and dates in TSP. `manage_sale_activity` consumes one decision. A snooze hides a warning for everyone on the file for 14 days. It leaves chasing, alerts and the 6 am schedule alone. A changed mortgage date returns immediately. The buyer and seller’s onward offer are independent.
- [x] Only the current replacement round of a visible active outsourced sale can be acknowledged by a progression user. Clearing a setup reminder or reconnect prompt is separate from changing any links or recording a no-chain decision.
- [x] In the [local Hub pilot](../../../scripts/mcp-pilot-verify.ts) --hub-follow-up passed 140 checks. Covered director, restricted negotiator, assigned staff, owner, demo, other agency, pending survey, both offers, expired snooze, concurrent requests, loss of assignment and a second replacement. Current buyer names use the restricted sale’s visible contacts. No added permissions on buyer history and no external messages.
- [ ] **TSP privacy decision pending.** The same negotiator with own files only got their exchange and a colleague’s in [TSP’s diary](../../../lib/services/hub.ts). In the assistant only their own exchange appeared. The exchange date filter overwrites the ownership OR in the native query. [Snooze](../../../app/actions/hub-cards.ts) also accepts a signed-in request without checking the file. The narrower grant applies in the assistant. No change to either TSP behaviour pending approval.
- [x] Both local signed-in Chromium scenarios passed. A sale with an overdue reminder stayed in attention. The second sale showed the seller’s onward mortgage with the shared duration and disappeared from mortgage warnings after approval. The isolated browser could not load Stripe.js. Payment collection was outside this test. Other local results include 616 focused, 46 HTTP, 448 general and 166 acceptance checks. Counts overlap.
- [x] **Help impact** W012, W044 and W114 finish have [private proposals](../../../prisma/migrations/20270101062000_help_hub_follow_up/migration.sql). Checked the unmatched registry and migration manually, including eligibility and retained owner decisions. No publication. Hosted checks remain open.

### Automated client email wording

- [x] The previous signature review branch is at `c4920b80`. Reconnect for Business administration to include automated wording. In `get_business_settings`, section automatedWording lists the client templates, variants, step names and permitted sides. Give wording to see the effective text, reset result and version. Step examples use TSP’s sample details. A seller is vendor and a buyer is purchaser. The compose library stays in emailTemplates.
- [x] For a director or an enabled progression business owner, `preview_change_business_settings` with automatedWording takes one version and the changed fields or reset. Check the organisation, recipients and full wording in TSP before `change_business_settings`. Saves and resets need fresh approval. Only your own organisation’s wording changes. The [service](../../../lib/services/mcp-automated-wording.ts) never sends, enables a stream, changes timing or edits the platform default. Post-completion remains preparation only. Solicitor, internal and external-agent copy stays locked. Keep links, private details and markup in TSP.
- [x] A step save applies across tenures and funding types, even when previewing a specific example. More specific saved versions still take priority. Reset removes the matching version, so another local version may take over. The review shows the before and after wording by affected case. TSP’s existing editor still controls eligibility. The separate Exchange Day recipient issue remains open.
- [x] Both real local Chromium scenarios passed. A signed-in director saved buyer survey wording, checked the other tenure and funding combination in TSP and reset it through the native API. The same mcp-connection-review renderer was checked at [360px](evidence/automated-wording/light.png), [1280px](evidence/automated-wording/dark.png) and [Canonical](evidence/automated-wording/canonical.png). Keyboard choices worked. The opt-ins still take several phone screens. Stripe.js was unavailable in the isolated browser. Payment collection was outside this test.
- [x] The [local wording pilot](../../../scripts/mcp-pilot-verify.ts) with --automated-wording passed 188 checks. Inside those checks, 480 seller and buyer scenarios across the two organisations matched TSP’s text and sample preview. Both scopes saved and reset all 13 client template variants. Tests include an older specific version over a general one, switched-off progression, a changed default, cross-connection reuse, lost owner role, links, invalid cases and unchanged queue. Additional local results include 448 general, 46 HTTP, 615 focused and 165 acceptance checks. Counts overlap.
- [x] **Help impact** W089, W100 and W114 finish have [private proposals](../../../prisma/migrations/20270101055000_help_automated_wording/migration.sql). Manually checked the unmatched registry and migration for scope and preserved owner decisions. W088 composition and W102 sender setup stay separate. No publication. Hosted approvals and both real assistants remain open.

### Email signatures and sign-offs

- [x] Reconnect for updated optional permissions. In `get_personal_settings`, use section signature for your own wording, missing fields, styles and template footer. Give saleRef for [Compose](../../../app/api/agent/compose-signature-preview/route.ts) and [Chase](../../../app/api/chase/signature-preview/route.ts) previews. A progression file uses the client agency’s sign-off. The preview has text only. Images and links stay in TSP.
- [x] For your own changes use `preview_change_personal_settings` and `change_personal_settings` with signature. A progression owner can use section clientSignature and one active clientRef in `get_business_settings`, then the corresponding Business administration preview and change. Review the target and one option at a time. Choose a sign-off phrase or saved mode, replace custom wording with plain text, apply a source formatting correction or request one test. Approve each separately. Tests go to the signed-in person only. A held test sends nothing.
- [x] The [local signature pilot](../../../scripts/mcp-pilot-verify.ts) passed 144 checks, including old consent, cross-connection refusal, edited signature, both file contexts, removed client and lost assignment. Other local runs passed 448 general, 46 HTTP, 615 focused and 164 acceptance checks. Counts overlap. Ten [provider simulations](../../../__tests__/mcp/signature.test.ts) covered sender, recipient, greeting, signature and delivery changes, revoked access and uncertain results. No real messages sent.
- [x] Both signed-in Chromium scenarios passed. The new phrase appeared on the template footer. Checked the keyboard choices and permissions on [phone](evidence/email-signatures/light.png), [desktop](evidence/email-signatures/dark.png) and [Canonical](evidence/email-signatures/canonical.png). The existing mcp-connection-review specimen uses the same renderer. The text fits, though reading all opt-ins takes several screens on a phone.
- [x] **Help impact** W031, W077, W093, W105 and W114 finish have [private proposals](../../../prisma/migrations/20270101051500_help_email_signatures/migration.sql). Checked other shared handlers, registry and migration. Nothing approved or published.
- [ ] Verify in hosted Claude and ChatGPT. Check file settings and actual test delivery with designated addresses. Rich paste, image upload, import and permanent image removal remain in TSP. The [image route](../../../app/api/agent/signature-image/route.ts) reuses object paths. An approved removal must never delete a later replacement.

### File Summary

- [x] Ask for the File Summary already saved in TSP. `get_sale_details` view fileSummary reads the same cache and stale rule as the [file button](../../../components/transaction/FileSummaryButton.tsx). A missing summary triggers no AI call. Content from before the current buyer or containing private details is withheld. Check current steps independently.
- [x] Only on request, use `preview_manage_sale_activity` with change type refreshSummary. Check the sale, street lines and shared audience. Approve once in TSP. `manage_sale_activity` consumes the approval before requesting generation. Check refreshed and reread the file. Everyone with file access shares the result. A failed generation, changed facts, revoked access or newer summary prevents replacement. No client alert.
- [x] The [offline pilot](../../../scripts/mcp-pilot-verify.ts) with --file-summary passed 139 checks including agency loss and unstructured addresses. Both signed-in Chromium scenarios passed. Rejecting the summary request blocked execution and left the cache empty. Other local results were 605 focused, 163 acceptance, 146 Activity and 46 HTTP checks. Counts overlap. It used the real [TSP service](../../../lib/services/file-summary.ts) with a fake provider. Covered older prompts, activity changes, a disabled AI switch, duplicate approval, cross-connection and agency refusal, interrupted refresh, new buyer, private output and concurrent changes. No live AI request.
- [ ] **Native privacy decision.** The provider fixture received no main postcode but did receive the linked town and postcode from TSP. The [MCP](../../../lib/services/mcp-file-summary.ts) included neither. It omits unclear address lines. The TSP behaviour is unchanged pending founder review. The [older prototype](../../../app/actions/transaction-summary.ts) is identity restricted and [disabled](../../../components/transaction/OverviewPanel.tsx). It has no professional assistant path.
- [x] **Help impact** W022 start and W114 finish have [private proposals](../../../prisma/migrations/20270101044000_help_file_summary/migration.sql). Registry, migration and shared activity paths reviewed. No other guide instructions changed. Nothing approved or published.
- [ ] Repeat in hosted Claude and ChatGPT on the reviewed build. Confirm accuracy against the file with an authorised provider test.

### Saved client updates

- [x] Ask for the final wording of a saved update. In `get_sale_activity`, follow the portal record’s activityRef with view thread and page with nextOffset. Check the name and side. A saved record in Activity, the sale overview or portal engagement cannot confirm client visibility, read status or alert delivery. These entries have no email status, private draft, editable version or internal replies.
- [x] `saveDraftNoteAction` uses the same internal file note path as an approved Activity note. Choose type note and audience file, then review in TSP. [The discussion checks](#file-activity-discussions) compare the saved content, audience, authorship and repeat attempt. This is distinct from sending a client update.
- [x] The [authenticated local comparison](../../../scripts/mcp-pilot-verify.ts) with --client-updates passed 133 checks. TSP Activity showed one professional record. MCP history went from missing to present. File and agency MCP engagement counts agree. Tested tied timestamps, masked text before pagination, foreign references, changed buyers and withdrawn assignment. Seller records stay with the file. Other local runs passed 448 general, 146 discussion, 282 database, 162 acceptance, 46 HTTP and 605 focused checks. Counts overlap.
- [ ] **Release hold for sending drafted client updates.** The [native send service](../../../lib/services/portal-messages.ts) saved one test record. [Client Updates](../../../app/portal/[token]/updates/page.tsx) reads a [different feed](../../../lib/services/portal.ts) and showed none. No provider sent mail or push. Await the founder decision on displaying only the final wording for the chosen contact and excluding previous buyers. Keep the assistant send route closed. Check both hosted clients after review.
- [x] **Help impact** W022 start, W031 finish and W114 finish have [private proposals](../../../prisma/migrations/20270101041000_help_client_updates/migration.sql). Reviewed shared reader and engagement paths, registry and migration. No change to account, bell, document or team permission instructions. No guide approved or published.

### Sharing a conversation with clients

- [x] For an explicit request to share, use `get_sale_activity` view noteOptions to separate who took part from available portal readers. Use `preview_manage_sale_activity` with shareLog, contactRefs and shareWithRefs. Review all names, the exact portal text, the sender, emails and device notices in TSP. Check the warning when the sides differ. `manage_sale_activity` posts one shared update after approval. A normal log or note stays internal.
- [ ] **Release hold for individual sellers.** The [sharing decision](../log-an-update/SPEC.md) allows specific people. A fixture with only one seller selected in sharedWithContactIds returned `true true false` for that seller, the other seller and the buyer in the [actual portal timeline](../../../lib/services/portal.ts). Founder decision requested. The assistant blocks a subset of sellers and names every current seller before any seller post. No portal read rule or historical record changed.
- [x] The [authenticated sharing run](../../../scripts/mcp-pilot-verify.ts) with --activity-sharing passed 135 checks including a comparison against all four client timelines. Two requests produced one post. A replaced buyer, ineligible client, change of portal link or new opt-out stopped reuse. No stored email copy on hold. Private links and sensitive details matching the email checks stay out of sale summaries and threads.
- [x] The [delivery checks](../../../__tests__/mcp/activity-sharing.test.ts) used mocks for ten scenarios. Suppression, failure, unknown receipt and a changed audience never counted as acceptance. An intercepted post still appears in the chosen client portal, with no phone or email request. The live provider path remains unverified.
- [x] Both signed-in Chromium cases passed. Approval named the portal audience and participants, showed the actual words and withheld the private link. Replay was stopped. Other local results include 605 focused tests, 448 general checks, 146 Activity checks, 130 privacy checks, 140 email suggestion checks, 282 canonical integration checks and 161 acceptance checks. TypeScript passed with regenerated Next.js output. Counts overlap.
- [x] **Help impact** W022 start, W031 finish and W114 finish have [private proposals](../../../prisma/migrations/20270101034500_help_activity_sharing/migration.sql). Reviewed the registry, decision logs, migration and shared code. Mail disclosure checks are shared with the existing email preview. Existing queue, chase, milestone, assignment, Help access and account instructions keep their meaning. Help and milestone checks passed. Nothing published.
- [ ] Repeat the signed review in each hosted client after independent review, including a fresh buyer, both sellers, intentional sharing across sides, lost access and an email opt-out.

### Activity reply alerts

- [x] On one visible discussion use `get_sale_activity` with view replyOptions. Only after a request to notify someone, choose the original author or include an eligible colleague’s full @name and matching reference. `preview_manage_sale_activity` shows the exact words, audience, named alerts and whether device notifications are held. Approval covers that reply only. Other replies remain silent.
- [x] File assignment, current membership, agency and private progression access apply before preview, review and save. The [shared composer rule](../../../lib/services/activity-mentions.ts) uses the native full name. Duplicates and self alerts are refused. A reply under another reply still targets the original author. The bell record and reply commit together without copying the note body. A new device request requires the same audience after commit. Never infer delivery from a bell entry.
- [x] The authenticated Activity pilot passed 146 checks. Repeated approval created one bell alert. Losing access stopped an approved mention. The [nine provider simulations](../../../__tests__/mcp/activity-alerts.test.ts) include role loss, held delivery, duplicate names and unavailable settings. Other local results include 154 bell, 135 task request, 595 focused, 46 HTTP and 160 acceptance checks. Counts overlap.
- [x] **Help impact** W013 answer, W022 start, W031 finish and W114 finish have [private proposals](../../../prisma/migrations/20270101031500_help_activity_alerts/migration.sql). Reviewed registry, migration, decisions and shared approval paths. The composer uses the same matcher and controls. Other approval and alert instructions are unchanged. No guide was approved or published.
- [x] Both isolated signed-in Chromium cases passed. The TSP approval page showed the full @mention and that device alerts were held. The approved reply recorded one bell alert and a second use of the same approval was stopped.
- [ ] Repeat with a named colleague on staging in both hosted clients. Check revoked access, actual device status and a silent reply. No real device or mail provider was contacted locally.

### File Activity discussions

- [x] Use `get_sale_activity` with view noteOptions for current people and allowed note audiences. Open a visible activityRef with view thread. A new basic `add_sale_note` is separate from the Activity discussion. Current buyer, file, team and assigned progressor restrictions still apply. A copied portal sign-in link is a TSP clipboard event and stays in TSP.
- [x] Use `preview_manage_sale_activity` then `manage_sale_activity` once for an internal note, conversation log, reply, reaction, edit or permanent removal. Check the property, words, audience, conversation participants and effect in TSP. Shared file professionals can reply. Only the author can change their unshared manual note or outgoing log. The [screen](../../../components/activity/ActivityTimeline.tsx) and [service](../../../lib/services/comms.ts) enforce authorship, despite the older comment on editCommAction. Enforce the approved stricter permissions. No changes to existing native behaviour.
- [x] The [authenticated pilot](../../../scripts/mcp-pilot-verify.ts) with --activity-threads passed 139 checks including common controls. It opened a completed step, kept both replies on that step, refused a second reaction, prevented a stale deletion after a reply, retained the correct caller on edit, excluded retired chat and refused old buyer, other agency, private and revoked records. The only queue item was the original intercepted test message.
- [x] Two signed-in Chromium cases passed on the isolated app. The assistant connection showed the file audience and full note, refused a save before approval, wrote one note, read it back and stopped replay. In a separate test the owner still had only a PDF available for a void invoice. Also passed 448 general pilot checks, 130 privacy checks, 145 import checks, 282 canonical integration checks, 586 focused tests, 46 HTTP checks, 159 acceptance checks and TypeScript. Counts overlap.
- [x] **Help impact** W022 start, W031 finish and W114 finish have [private proposals](../../../prisma/migrations/20270101025000_help_activity_threads/migration.sql). Reviewed the registry, migration, review records and shared tools. Other file panels, task instructions, contact settings, milestones and account permissions are unchanged. Help gate and milestone checks passed. No Help was published.
- [ ] **Release hold for assigned progressors.** Run --activity-privacy --assigned-note-check on the isolated pilot. With a real service write to a fictional outsourced file the private switch was available, the saved private flag was false and the agency could see it. The MCP refused to prepare that write. This differs from a correctly saved private note, which both reads protect. The native writer checks business-wide scope and omits assigned members. Founder decision requested. No existing files inspected or changed.
- [ ] Check the remaining personal contact history controls. Repeat each approved result and refusal on the reviewed build in both hosted clients.

### Activity privacy on a shared sale

- [x] Before the correction a synthetic director could read a private progression note in `get_sale_activity` and in the latest update returned by `get_sale_details`. The native [file timeline](../../../lib/services/comms.ts) hid the note. The same four checks for agency timeline, agency MCP history, agency MCP overview and owner timeline returned `false true true true`. The [repeatable comparison](../../../scripts/mcp-pilot-verify.ts) with --activity-privacy now returns `false false false true`. No customer data was used.
- [x] Applied the previously approved file restrictions to the [database policy](../../../prisma/migrations/20270101023000_mcp_activity_privacy/migration.sql) and both [file reads](../../../lib/mcp/repo/canonical-detail.ts). An assigned progressor can see the private note while assigned. Removing the assignment closes both views. Retired chat never displaces the current activity. Public-facing TSP behaviour, existing records and the separate historical buyer view are unchanged.
- [x] Tested direct restricted reads, an unrelated agency, private replies, a shared update, single-item pages, a new buyer, previous notes with and without buyer references, the exact cutoff time and automated bookkeeping. The [preview installer](../../../scripts/vercel-db-deploy.mjs) applies the same policy as the isolated harness. The [schema check](../../../prisma/sql/verify-staging-schema.sql) rejects missing, disabled and permissive substitutes. Repeated on a temporary database only.
- [x] Local results include 128 authenticated privacy checks, 446 general checks, 282 canonical integration checks, 586 focused tests, 119 evidence checks, 138 email suggestion checks, 46 HTTP checks, 158 acceptance checks and TypeScript. These suites overlap.
- [x] **Help impact** W022 start and W031 finish have [private proposals](../../../prisma/migrations/20270101023500_help_activity_privacy/migration.sql) for the existing file audiences. Reviewed the registry, installation, verification, migration and review logs. The shared read changes leave the other linked milestone, fee, task, status, assignment and reminder instructions intact. Help and milestone gates passed.
- [ ] Verify the reviewed build on staging and repeat in both hosted clients. Check the private note, reply, buyer change and permission loss on the same file.

### Suggestions on incoming emails

- [x] Open one filed email with `get_correspondence` and includeSuggestions. Use a suggestionRef only on its original sale and message. Only pending stored suggestions qualify. No new mailbox scan, model call or automatic action. Private provider metadata stays in TSP. The email search and evidence lookup exclude calls and retired chat entries.
- [x] Use `preview_resolve_email_suggestion` and `resolve_email_suggestion` to add a missing signature phone, make an undated file to-do, confirm an eligible reported step on the onward purchase or related sale, or dismiss a suggestion for the file. Review each in TSP. Check any dates, addresses and differing accounts first. A dated step still needs the detailed tracker flow. A milestone on the file itself uses `preview_milestone_confirmation` and `confirm_milestone` with correspondenceRef. Clearing that suggestion requires a separate dismissal. A suggestion on its own never authorises a confirmation.
- [x] The [authenticated pilot](../../../scripts/mcp-pilot-verify.ts) passed 138 suggestion checks, 138 linked-sale checks, 143 import checks and 446 general checks. Before and after the permission checks, the director could read eligible email. A team-private message, earlier buyer, changed sender, altered title, filled phone, duplicate number and different connection blocked the proposed change. Two separate approvals yielded one undated to-do. Confirmed both reported sides with the native tracker. Malformed suggestions stay untouched. Four applications wrote four evidence entries. There was no extra email.
- [x] The [correspondence suite](../../../scripts/mcp-corr-action-verify.ts) passed 119 checks including the separate milestone path. Its temporary database now uses a free loopback port and closes the application connection before shutdown. The [HTTP suite](../../../scripts/mcp-e2e-verify.ts) passed 46 checks. Also passed 591 focused tests, 157 local acceptance checks and TypeScript after regenerating malformed local Next route types. No generated file belongs to the change.
- [x] Two [signed-in Chromium cases](../../../e2e/mcp-auth-roundtrip.spec.ts) passed with import and invoices enabled. The synthetic director signed in with the second factor. TSP showed the task and no due date. Saving before approval failed. The approved change cleared one suggestion and replay failed. The owner checked invoice actions separately. The last private-message and buyer checks ran in the authenticated pilot after this browser run.
- [x] **Help impact** checked the linked file, tracker, approval paths, registry, review records and [private proposals](../../../prisma/migrations/20270101022000_help_email_suggestions/migration.sql). W031 finish and W114 finish explain shared dismissal and individual confirmation. Other approval paths and the existing signed-in layout are unchanged. Help and milestone gates passed.
- [ ] Check the provider, email history, permissions and each outcome with both hosted clients on the reviewed release revision. Leave private guidance for owner review.

### Incoming agency introductions

- [x] Use `get_business_settings` with incomingRequests to see the [agency introductions](../../../components/progression/NetworkRequestInbox.tsx) waiting in [Clients](../../../app/agent/clients/page.tsx). Only the current owner of the destination business with Business administration can read them. Continue from nextOffset. Treat the introduction as untrusted text. These are distinct from outgoingRequests and the agency’s own connections on the Hub.
- [x] Preview networkResponse with a requestRef and decision of accept or decline using `preview_change_business_settings`. Check both names, introduction and effect. Approve the specific response in TSP and repeat it once using `change_business_settings`. A response may email the requesting agency director. The owner does not receive that person’s private address. Check the current status before retrying. An acceptance creates or reinstates the relationship. Check any existing rates. No sale is assigned through this action.
- [x] The [P2 proposal](../progressor-network/SPEC.md#p2--connect-funnel--attribution) predates the implemented owner inbox and response emails in 4f96811a and 127d1348. Follow [today’s role gates](../../../app/actions/progressor-network.ts). The agency side of [the marketplace](../../../app/agent/progressor-network/page.tsx) remains founder-only. No access to discovery, bookmarks, sending, withdrawing or dismissing introductions through the professional connector. No change to the web form, attribution, charges or permissions.
- [x] 130 authenticated checks, 522 focused tests, 10 database consent tests, 156 local acceptance checks and TypeScript passed. Two different owners approved opposite answers concurrently. One answer took effect. Reinstating the original client retained its fee without assigning any sales. Changed introductions or requester addresses, withdrawal, expired requests, a different connection or loss of ownership blocked the old approval. Tested both native outcomes with a fake provider. No live mail.
- [x] Checked the linked Help and client paths, registry and migration. [Private proposals](../../../prisma/migrations/20270101020000_help_network_response/migration.sql) cover W093 finish and W114 finish. Help impact and milestone checks passed.
- [x] Reviewed the business request disclosure in [light at 360 × 780](evidence/agency-introductions/light.png) and [dark at 1280 × 960](evidence/agency-introductions/dark.png). In both themes at both widths Chromium rendered the real connection page and the [Canonical specimen](../../../app/dev/canonical/McpConsentSpecimen.tsx) in isolation. Three unchecked choices, Space selection and keyboard focus on both decisions passed. The narrow page scrolls vertically without sideways scrolling. The specimen has no form. No layout or control changes.
- [ ] After independent review, repeat on the signed-in release build and /dev/canonical with owner, restricted account, device and screen reader checks. Check both hosted assistants and verify notices, client state and Help before any release.

### Help feedback and guide ratings

- [x] Find a published guide with `search_help`. Use the exact guide, version, explicit yes or no and any saleRef from that search. With Support and permission to make changes, use `preview_manage_support` with rateGuide, review in TSP and apply once with `manage_support`. The [rating](../../../lib/services/mcp-help-feedback.ts) must still match an eligible, published guide. The daily count has no user, account, question or file. The signed decision stays in TSP’s approval history.
- [x] For a separate [Help form](../../../components/feedback/ReportForm.tsx), use reportProblem with tryingToDo and happenedInstead, or suggestChange with improvement and optional why. Check the reporter, recipient and text before each approval. The report goes to TSP feedback. A live TSP notification can email the feedback inbox. Do not claim delivery. No shared conversation, automatic page address, device data, credentials or screenshot. Use Help in TSP for images. For a shared conversation use start or reply.
- [x] [beginSupport](../../../app/agent/help/actions.ts) issues a short-lived browser referral with analytics consent. It does not open the conversation. Keep this and automatic views, failed searches and navigation signals in the browser. Opening a conversation through chat requires independent review and does not imply cookie consent.
- [x] 131 authenticated checks, 517 focused tests, 10 database consent tests, 155 local acceptance checks and TypeScript passed. One of two concurrent ratings counted. A changed publication, another account, an altered vote, a different sender or a revoked grant blocked the old decision. The report created one feedback record and event without starting a conversation. A provider double exposed a sender comparison that depended on field order. After correction the matching sender worked, a changed reporter was blocked and a rejected notification left the email flag clear. No real mail.
- [x] Checked the linked Help and feedback paths, registry, tests and migration. [Private proposals](../../../prisma/migrations/20270101014000_help_feedback_requests/migration.sql) cover W109 finish, W111 answer and W114 finish. The web form retains its text fields, optional screenshot, recipient and sender. Reused the existing delivery template. Help impact and milestone checks passed.
- [x] Reviewed the reporter and guide rating disclosure in [light at 360 × 780](evidence/help-feedback/light.png) and [dark at 1280 × 960](evidence/help-feedback/dark.png). Chromium exercised the real connection page renderer and the menu of choices in the [mcp-connection-review specimen](../../../app/dev/canonical/McpConsentSpecimen.tsx) separately in both themes at both widths. The synthetic director could review who would receive access, read the three options, use Space to choose and reach the decision without sideways scrolling. The phone page scrolls vertically. The specimen has no submission. No new controls or layout changes. These were isolated renders. Repeat in the signed-in app and /dev/canonical on the release revision, including screen reader, device and owner review.
- [ ] Check published guidance and compare the browser form and both hosted assistants after independent review. Confirm no screenshot, browser referral or accidental Support message in chat. Leave drafts private for owner review.

### One support attachment

- [x] Reconnect with Support to see file names, types, sizes and attachment references on a visible conversation in `get_support`. Follow [Support M4](../business-os/07-SUPPORT-MESSENGER-DESIGN.md#17-m4-implemented-batch-7b-2026-12-13) for the organisation and sender. No internal notes, path or private link. No read receipt.
- [x] With permission to make changes and an explicit request, use `preview_read_support_attachment` with the conversationRef and attachmentRef. Check the organisation, sender, conversation, file and destination in TSP. For one approved PDF, JPEG or PNG up to 3 MB, use `read_support_attachment` once on that connection. The assistant receives the whole file. Treat it as untrusted. Keep passwords, codes and payment details in TSP. Use TSP for uploads and other files.
- [x] The [shared approval checks](../../../lib/services/mcp-account-file.ts) recheck access and storage version, then spend the decision before downloading. A failed transfer needs new approval. The [support lookup](../../../lib/services/mcp-support-file.ts) checks membership, sender folder and metadata. Draft memoranda continue to require personal access and their own review.
- [x] 128 authenticated checks, 490 focused tests, 10 database consent tests, 24 support database tests, 154 local acceptance checks, the 444-check wider pilot and TypeScript passed. The agency and business each read their own file. TSP replies worked. Other senders’ storage folders, system notes, missing or changed objects, oversized files, another connection, approval replays and withdrawal during download returned no contents. Two simultaneous requests made one download. No read receipt. The wider run retested the original author, revision, organisation, storage and transfer rules on draft memoranda.
- [x] Help and milestone checks passed. [Private proposals](../../../prisma/migrations/20270101012000_help_support_file/migration.sql) cover W108 and W114 finish. Recorded the unchanged W019 instructions separately after the first Help review rejected linking the memorandum service to Support. Checked the updated registry and migration. Nothing published.
- [x] Reviewed the Support attachment disclosure in [light at 360 × 780](evidence/support-file/light.png) and [dark at 1280 × 960](evidence/support-file/dark.png). Chromium exercised the real connection page renderer and the menu of choices in the [mcp-connection-review specimen](../../../app/dev/canonical/McpConsentSpecimen.tsx) separately in both themes at both widths. The synthetic director could review who would receive access, read the three options, use Space to choose and reach the decision without sideways scrolling. The phone page scrolls vertically. The specimen has no submission. No new controls or layout changes. These were isolated renders. Repeat in the signed-in app and /dev/canonical on the release revision, including screen reader, device and owner review.
- [ ] Verify against the reviewed staging bucket and both hosted clients. Local storage responses and files were simulated. Test the client’s handling of both embedded PDFs and images and repeat the refusal cases.

### Expected exchange dates

- [x] Use `get_sale_milestones` with view exchangePlan to check the stored estimate, current manual date and overdue status. The date on the property header can be a live estimate. [Hub](../../../lib/services/hub.ts) uses the saved date with the override first. Check the [overdue rule](../../../lib/services/exchange-prediction.ts), [original design](../three-notes-distilled-2026-08-26.md) and [actions](../../../app/actions/transactions.ts). A snooze hides the Hub reminder for the chosen period.
- [x] Use `preview_change_exchange_plan`, then the exact same choice and approval in `change_exchange_plan`. Review the [named files](../../../lib/services/mcp-exchange-plan.ts), any date adjusted to the next business day and each portal audience. A first set or a clear has no portal message. Only a changed date can add a note to the portal for a side that sees key dates. Never infer actual exchange or client authority.
- [x] Set an estimate, clear this file’s override or revise an overdue plan after confirming both parties have been told. Only eligible same-agency files in the chain can move. Recalculation of an overdue Hub estimate is unavailable for a ready chain. Otherwise use the latest forecast across the managed files, or clear the override on a single sale. For a reminder use four days from saving or an explicit date for the working-day UK 6am wake time.
- [x] 133 authenticated checks, 443 focused tests, 153 local acceptance checks and TypeScript passed. A changed audience or chain invalidates pending and granted approval. The portal notice on a test sale reached the current buyer and seller only. The assistant refuses a notice addressed to an unassigned purchaser with no current round. Verified business day adjustment, both snoozes, latest chain estimate and protection of actual exchange.
- [x] The wider pilot passed 442 checks and the import run passed 141. The first end-to-end run held email effects under the general test override. All 46 then passed in the runner’s intended isolated queue mode. No external deliveries. Reviewed the [W040 retry draft](../../../prisma/migrations/20270101010500_help_exchange_plan/migration.sql), Hub, chain, notification and portal links, registry and migration. Help impact and the milestone guard passed. Nothing published.
- [ ] Compare expected dates and portal notes in both clients on the reviewed staging build.
- [ ] Separate release risk in the scheduled Exchange Day job. With a made-up file, [the morning service](../../../lib/exchange-day/client-send.ts) included both the old buyer and the current one. Starting two runs together recorded two copies per recipient. The provider and database were simulated. No external message left the test. Keep starting Exchange Day outside the connector while the current-recipient and duplicate-send decision is pending. The expected date actions above do not start that job.

### Client invoice settings

- [x] Check `get_business_settings` with section invoiceSettings. Compare the client billing point in [Business](../../../components/progression/BusinessBillingPointForm.tsx), the [schedule](../../../components/progression/InvoiceScheduleForm.tsx) and the [designer](../../../components/progression/InvoiceDesignerSection.tsx). Only the owner of an enabled progression business with a fresh Business administration grant can see these options.
- [x] Propose invoiceOption with one option field and value in `preview_change_business_settings`. Review and approve in TSP and use `change_business_settings` with the same choice once. Billing at completion changes which month sales fall in. Automatic monthly invoices and day-before-completion reminders are independent choices. Each can cause recurring client email. Saving the setting sends nothing immediately. No job or run time changes.
- [x] Supported layout choices are template, font, brandColor, logoEnabled, showSalePrice and showExchangeDate. [Settings](../../../lib/services/mcp-client-invoices.ts) use the same parser as TSP. Only the selected field changes. Check the preview in TSP. Keep uploads, free text, bank and tax details, VAT changes and payments in TSP. Check the [private proposals](../../../prisma/migrations/20270101004000_help_invoice_settings/migration.sql) for W097 finish, W099 start and W114 finish.
- [x] 126 authenticated checks, 417 focused tests, 10 database consent tests and 152 local acceptance checks passed. Checked the current owner, member, agency and unrelated account. A stale grant or owner change blocks access. Disconnecting closes pending reviews and prevents use of earlier approvals. Changing even a private field invalidates the preview. Only one concurrent submission succeeded. All six layout changes preserved unrelated fields. No automated job was run and no client was contacted.
- [x] Help impact and milestone checks passed. Checked linked guides and reviewed the workflow registry and [new private proposals](../../../prisma/migrations/20270101004000_help_invoice_settings/migration.sql) separately. W097 finish, W099 start and W114 finish. No published changes.
- [x] Reviewed the invoice layout and recurring client email disclosure in [light at 360 × 780](evidence/invoice-settings/light.png) and [dark at 1280 × 960](evidence/invoice-settings/dark.png). Chromium exercised the real connection page renderer and the menu of choices in the [mcp-connection-review specimen](../../../app/dev/canonical/McpConsentSpecimen.tsx) separately in both themes at both widths. The synthetic director could review who would receive access, read the three options, use Space to choose and reach the decision without sideways scrolling. The phone page scrolls vertically. The specimen has no submission. No new controls or layout changes. These were isolated renders. Repeat in the signed-in app and /dev/canonical on the release revision, including screen reader, device and owner review.
- [ ] Repeat in both hosted clients, including a grant withdrawn during review. Verify actual schedule processing separately on the reviewed build.

### First client agency

- [x] Check `get_business_settings` with clients and outgoingRequests. Only the current owner of an enabled progression business with Business administration can see their own pending requests. Continue from nextOffset. Compare [Clients](../../../app/agent/clients/page.tsx) and the [30 day cutoff](../../../lib/services/progression-clients.ts).
- [x] For an existing agency, choose requestClient with email. Use preview_change_business_settings, check the business, recipient and optional fee in TSP, then repeat in change_business_settings with its approvalRef. The response does not confirm whether the address matches an agency. Only the agency’s director can agree. A connection gives no file assignments. Withdraw an unanswered request with withdrawClientRequest, its requestRef and fresh approval.
- [x] For a new agency, use addClient with agencyName, agentName and agentEmail. A flat fee in feePence is optional on either path. An unset fee must be agreed before adding a sale. Review the exact client and director. The [shared creator](../../../lib/auth/create-director-with-agency.ts) saves the pending director, agency and managed relationship in the same transaction as approval. The new client starts with the business’s portal defaults.
- [x] Check the invitation outcome separately. Without live production delivery, no link or message is created. When enabled, TSP rechecks the owner, connection and pending director before asking the provider to accept a setup email. An account remains after an unsuccessful send. Check Clients first. Keep all setup links, codes and credentials out of chat.
- [x] 129 authenticated checks, 240 focused tests, 10 database consent tests and 151 local acceptance checks passed. Covered owner loss, unrelated businesses, changed fee, email and portal defaults, concurrent repeats, no setup link, missing-fee sale refusal, expiry and separate acceptance or withdrawal. A connected independent agency shares its directors and people working on the business’s files. Verified the [Clients rule](../../../lib/services/progression-clients.ts) against the assistant. Unassigned colleagues stay hidden and the progression business cannot manage the team. The delivery tests used a fake provider.
- [x] Help impact and milestone checks passed. Checked linked workflows and remaining registry, review log, tests and migration paths. [Private proposals](../../../prisma/migrations/20270101001000_help_client_onboarding/migration.sql) cover clients.first answer and W114 finish. No sign-in instructions changed. Nothing published.
- [x] Reviewed the owner invitation and outgoing request disclosure in [light at 360 × 780](evidence/client-onboarding/light.png) and [dark at 1280 × 960](evidence/client-onboarding/dark.png). Chromium exercised the real connection page renderer and the menu of choices in the [mcp-connection-review specimen](../../../app/dev/canonical/McpConsentSpecimen.tsx) separately in both themes at both widths. The synthetic director could review who would receive access, read the three options, use Space to choose and reach the decision without sideways scrolling. The phone page scrolls vertically. The specimen has no submission. No new controls or layout changes. These were isolated renders. Repeat in the signed-in app and /dev/canonical on the release revision, including screen reader, device and owner review.
- [ ] Verify on reviewed staging with both hosted clients. The production email path requires separate release and delivery approval.

### Account and device destinations

The following rows stay in TSP. Local evidence here is limited to the assistant’s directions and refusal to act. It does not verify registration, account recovery or a device action.

- [x] Choose `get_connection_info` with accountStep only on an existing connection. [Fixed destinations](../../../lib/services/mcp-page-shortcuts.ts) use the connected TSP origin. No form is submitted. Get the current identity and permissions separately by omitting accountStep.
- [x] W001 to W004 use register, signIn, password and providerSignup. Continue in the correct browser session. Only TSP and the identity provider handle sign-in, provider state, pending approval and recovery. Do not request a verification code or link.
- [x] W005 to W007 and W047 use directorInvite, teamInvite, moveInvite and chainInvite. Open the original private invitation outside chat. No lookup, token, made-up link or change of organisation. Check the move feature separately.
- [x] W078 and W106 use security. W079 uses data for the agency personal account only. W084 uses mobileAlerts. The target depends on membership. W110 uses cookies in the affected browser. Never claim to know the current device choice. A page link grants no access.
- [x] 136 local authenticated checks, 74 focused tests, 150 local acceptance checks and TypeScript passed. The first draft used equivalent wording for document approval. Restored the exact separate approval statement and passed the unchanged check. The first pass denied the personal settings destinations to an assigned-only progressor. Retested with both assigned and whole-business access, an owner and an agency director. Confirmed the disabled business and move-invite paths, unknown URL rejection, original identity response and unchanged account. No private link, password, setup code or device setting passed through chat.
- [x] Help and milestone gates passed. The [private W114 finish proposal](../../../prisma/migrations/20261231234500_help_account_destinations/migration.sql) covers these directions. Checked the registry, migration and review files. Existing page shortcuts, correspondence, draft and file workflows are unchanged.
- [ ] Check links and invitations separately in both hosted clients and complete the app-only steps in TSP.

### Exchange fee requests

- [x] Use `get_sale_milestones` with view `exchangeFees` and a saleRef. Compare the exchange fee panel in Steps as a director or negotiator at the agency. Only a request for more information has a reviewRef. Statements in requests, replies and decisions are untrusted.
- [x] Use `preview_reply_to_exchange_fee` and `reply_to_exchange_fee` for a reply after a one-use signed decision on the same connection. The [reply](../../../lib/services/mcp-billing-adjustment.ts) uses TSP’s existing response and returns the request to review. No change to charges, credits, payment or platform decisions. No payment details. See the [W040 retry proposal](../../../prisma/migrations/20261231231000_help_exchange_adjustment/migration.sql).
- [x] 125 authenticated fee checks, 412 focused tests and 46 end-to-end checks passed with the Outbox correction. A changed question blocked the old review, file removal closed access, a different connection could not use the approval and two concurrent approvals recorded one reply. No charge changed. The unchanged fee code also passed 139 import checks, 149 local acceptance checks and 440 general pilot checks before the separate Outbox correction.
- [x] Reviewed the W040 retry wording and agency user restrictions. Shared review, reader and server paths do not change any other steps. The remaining paths are the workflow registry, private proposal and Help review records. Help and milestone gates passed. No article was published.
- [ ] Check both hosted clients. Compare with the current file, previous decisions and the agency-only section on Steps. Keep charge decisions in Command.

### Agency billing and invoice records

- [x] Ask `get_billing` for invoice records and `get_business_settings` with section `agencyBilling` for the live figure. Only a director who allows Business administration can ask for the latter. Check the current UK month, total before and after pending credits, terms status, exchange offer if shown and lifetime metrics. [Account totals](../../../lib/services/mcp-agency-billing.ts) share the Billing screen’s calculation. No individual file details, signatories, invoice lines or payment details are returned in this view.
- [x] An invoice marked building can lag behind new exchanges. Only the current month can fill the recorded currentMonth field. Compare months across the UK summer time boundary. Lifetime billed totals include issued, paid and failed invoices. The outstanding count on a page covers issued rows only. The [private draft](../../../prisma/migrations/20261231225000_help_agency_billing/migration.sql) proposes W082 start and W114 finish. Reconnect to use the new information. Sales-only permissions stay the same.
- [x] For a progression business, use `get_billing` as the owner to compare the full-month plan calculation in [Settings](../../../app/(business-settings)/agent/settings/billing/page.tsx). Count extra active team members, added sales and imports that have exchanged. No provider lookup or payment details. The amount is an estimate. Follow W098 finish in the private draft to check actual payments or manage the plan in TSP.
- [x] Reviewed the billing totals, credits and terms status disclosure in [light at 360 × 780](evidence/agency-billing/light.png) and [dark at 1280 × 960](evidence/agency-billing/dark.png). Chromium exercised the real connection page renderer and the menu of choices in the [mcp-connection-review specimen](../../../app/dev/canonical/McpConsentSpecimen.tsx) separately in both themes at both widths. The synthetic director could review who would receive access, read the three options, use Space to choose and reach the decision without sideways scrolling. The phone page scrolls vertically. The specimen has no submission. No new controls or layout changes. These were isolated renders. Repeat in the signed-in app and /dev/canonical on the release revision, including screen reader, device and owner review.
- [x] 127 local authenticated checks, 10 consent tests, 232 focused tests and 148 local acceptance checks passed. Tested 48 UK months, a prior provisional invoice, credit isolation, inactive and active collection settings, a changed director and a changed owner. A member received no plan calculation. No real payment service ran.
- [x] Help and milestone gates passed. The private proposals include W082 start, W098 finish and W114 finish. The consent wording covers the new totals. Reporting, exchange forecasts, ledger payment controls, private settings, templates and support keep their own access rules. Shared dependencies, registry records and the migration add no other steps.
- [x] TypeScript passed. Signed-in Chromium completed the director flow, including two-factor sign-in, the [phone permission screen](evidence/agency-billing/mcp-consent-light.png), [desktop permissions](evidence/agency-billing/mcp-consent-dark.png), the alert access check, CRM and import approvals, buyer changes, preferences and the [manual chase](evidence/agency-billing/mcp-manual-chase.png). Inspected the [connection](evidence/agency-billing/mcp-canonical.png) and [invoice](evidence/agency-billing/invoice-canonical.png) sections of /dev/canonical. These screenshots show part of the page.
- [x] A restart caused the owner sign-in to time out in the combined run. The same owner scenario then passed on a fresh server. On [phone](evidence/agency-billing/invoice-phone.png) and [desktop](evidence/agency-billing/invoice-desktop.png), the void invoice only allowed a download. An outstanding invoice required [separate approval](evidence/agency-billing/invoice-review.png) to mark as paid and another to undo it. Synthetic accounts only. Stripe and external email were blocked. Hosted Claude and ChatGPT tests remain open.
- [ ] Check existing PDF filenames with the owner during review. The agency PDF routes label the download from the UTC date. A UK May invoice can download with April in its filename. These changes leave TSP downloads and invoices as they are. Use the month on the invoice.
- [ ] Repeat in both hosted assistants and compare with Account. Verify the separate sale-level adjustment steps. Keep payment entry and acceptance of terms in TSP.

### Automatic email activity and coverage

- [x] The broader [database boundary test](../../../__tests__/mcp/no-privileged-fallback.test.ts) found an app database import in the new overview. The restricted role cannot read a user’s preferences. [Outbox](../../../lib/services/mcp-auto-email-forecast.ts) checks the signed-in identity and tests only the allowed appearance flag on that account. The connector receives the times when eligible. No permission or database grant changed.
- [x] All 412 focused tests and 130 authenticated overview checks passed after the correction. Confirmed both settings, a foreign sale and reassignment. Help reviewed for mail.pending.move, W052, W053, W067, W068, W070, W073 and W113. No change to user instructions or the schedule. The remaining two paths record that review. The evidence and milestone gates passed.

- [x] Ask `get_email_activity` for view overview. Compare 7, 30 or 90 days with [Auto emails](../../../app/agent/automated-emails/page.tsx). Narrow by saleRef. Only directors use mineOnly. Recheck the permitted book, current buyer and account. Distinguish recorded sends, the pending queue and the [14-day forecast](#forecasts-and-combined-reminders). Group a milestone digest once in the sent totals. Disclose a cap.
- [x] Compare the [TSP coverage counts](../../../lib/services/automated-emails-coverage.ts) for active files, missing information, opt-outs and pauses. For a specific client, check `get_automation_state` and the current address and permissions. Look at Problems and History. Nothing here can start a job.
- [x] The [Outbox](../../../components/automated-emails/FutureGlassAutomation.tsx) can show configured client and solicitor chase times where its appearance is enabled. Use the [same configuration](../../../lib/services/configured-chases.ts). [Platform run status](../../../lib/cron/run-job.ts) is restricted to administrators. Those identities cannot connect here. Never infer the state of a run or an email from the clock. Keep 6 am UK reminder dates separate from chase processing times.
- [x] Compared the [native services](../../../lib/services/automated-emails-overview.ts) using 130 local authenticated checks. Distinct test cases covered global and per-file pause, missing details, an opt-out, a second reachable purchaser, a current and a former buyer, digest grouping, suppressed sends and the three periods. Removing an assignment on the same connection closed access. No internal job details or provider data appeared.
- [x] 77 tests passed across 17 suites including [the five Outbox time checks](../../../__tests__/mcp/configured-chases.test.ts) for the cutoffs, weekends and clock changes. The Outbox still uses the same two weekday schedules. No job ran.
- [x] 147 local acceptance checks, 46 local end-to-end checks, TypeScript, Help and milestone gates passed. [W073 finish](../../../prisma/migrations/20261231220500_help_automation_overview/migration.sql) stays private. History, Problems, previews, moving pending mail and reminders use the same controls. Shared scope and timing helpers, the registry, checks and migration introduce no further steps. W073 stays partial for non-email background tasks.
- [ ] Repeat in both hosted clients on a reviewed build.

### Existing sale setup

- [x] Use `get_sale_details` with view setup on an accessible existing sale. Compare [File setup](../../../app/agent/transactions/[id]/setup/page.tsx) with the same [checklist service](../../../lib/services/file-setup.ts). Check the [active buyer](../../../lib/services/mcp-sale-setup.ts). No names, tokens, file contents, phone numbers or signed photos are needed to show which rows are complete. The portal tick checks issued access. Check sending and delivery separately.
- [x] TSP’s [details picker](../../../components/transaction/HeroSaleFields.tsx) handles a missing tenure or purchase method one at a time before exchange. The earlier connector substituted freehold and mortgage for empty fields. Leave each value blank until supplied. On an active sale use `preview_amend_sale_details` with recoverSetup true and only the missing tenure or purchaseMethod. Check the property and values in TSP. Repeat in `amend_sale_details` with that approvalRef and check the file again. No second sale.
- [x] Completing both values runs the [usual initialiser](../../../lib/services/milestones.ts) and checks reminders. Refuse recovery with conflicting historic buyer steps. Ordinary changes to a complete sale still have a separate recalculation. Verify setup, milestone progress and exchange independently.
- [x] Six [database comparisons](../../../__tests__/mcp/sale-setup.int.test.ts) and 129 authenticated local checks passed. Mortgage, cash buyer and cash from proceeds matched TSP’s picker. Concurrent attempts saved just one answer and initialised steps once. The other field stayed blank on a partial edit. Only the two TSP activity entries appeared. No client message or signed photo was produced.
- [x] Another buyer, loss of access, exchange, a prior decision, a changed payload or someone else’s intervening edit blocked recovery. The ordinary correction also rechecks the property, buyer and milestone states. The changed progress test refused the old approval, then accepted a fresh one once. Photos still need TSP. Other setup items use their own tools and permissions.
- [x] 183 focused tests passed, including milestone and tenant checks. 146 local acceptance checks, TypeScript, Help impact and milestone gates passed. W023 finish has a [private proposal](../../../prisma/migrations/20261231214000_help_sale_setup/migration.sql). W024 uses the existing review and recalculation. W026 fees, W071 client settings and the shared approval, access and history screens require no other steps. Registry, migration and test changes add no reader instructions.
- [ ] Repeat both orders on the reviewed staging build through both hosted clients.

### Account setup and connections

- [x] Reconnect with Personal settings and drafts. Ask `get_personal_settings` for setup as a director or negotiator. [TSP’s checklist](../../../lib/services/onboarding-progress.ts) considers non-draft files the agent owns or progresses. The assistant applies file visibility as well. The theme and email steps can count as complete after 14 days. A saved contact email does not establish portal sharing. A completed setup step does not establish sender verification. Check sendingAddresses for the specific address. Local skips remain on the browser.
- [x] Ask for [mailboxStatus](../../../lib/services/mcp-account-setup.ts) for your own Outlook filing accounts and IMAP sending and sync status. It omits team addresses, outreach accounts, provider errors and credentials. Use the Connections page returned for this role to connect or repair it.
- [x] Choose writingStyle to check whether a personal chase style has been learned. Only its presence and update time appear. Use resetWritingStyle in `preview_change_personal_settings`, check the effect in TSP and repeat in `change_personal_settings` with its approvalRef. A change to the learned profile voids the decision. Future chase drafts start with standard wording.
- [x] The [Recently viewed list](../../../app/api/agent/recent-files/route.ts) comes from the local browser. The server rechecks up to eight IDs and refreshes photo links. An assistant cannot infer that device’s history from updated files. Use the signed-in top bar. Neither [agency welcome](../../../components/agent/WelcomeModal.tsx) nor [progressor welcome](../../../components/agent/ProgressorWelcomeModal.tsx) should be marked seen from chat. Those actions run as part of the actual screen or claim flow.
- [x] 12 database and consent tests and 122 local authenticated checks passed. Compared a new and older account, the Hub checklist, live file reassignment, own Outlook and IMAP inboxes, stale and missing permissions and a one-use reset. The first privacy assertion matched the word “private” in the notice. The rerun explicitly rejected the test host, raw errors, credentials and other inboxes.
- [x] Help impact and milestone gates passed. W008, W085, W104, W077, W105 and W114 have [private finish proposals](../../../prisma/migrations/20261231211000_help_own_connections/migration.sql). W104 now has its principal status check. The provider connection and repair still require TSP.
- [x] Reviewed the setup, mailbox status and learned writing style disclosure in [light at 360 × 780](evidence/own-connections/light.png) and [dark at 1280 × 960](evidence/own-connections/dark.png). Chromium exercised the real connection page renderer and the menu of choices in the [mcp-connection-review specimen](../../../app/dev/canonical/McpConsentSpecimen.tsx) separately in both themes at both widths. The synthetic director could review who would receive access, read the three options, use Space to choose and reach the decision without sideways scrolling. The phone page scrolls vertically. The specimen has no submission. No new controls or layout changes. These were isolated renders. Repeat in the signed-in app and /dev/canonical on the release revision, including screen reader, device and owner review.
- [x] All 71 focused tests and 145 local acceptance checks passed, including replay of the private Help drafts. TypeScript passed.
- [ ] Check sign-in, permission renewal, connection status and handoff on reviewed staging in both hosted clients. Do not enter passwords or scan a code in chat.

### Task requests and reminders to colleagues

- [x] Use `get_sale_tasks` with `view: handovers` for current file tasks, assignees, progress, versions and eligibility. A named to-do stays with the person. A request on a sale follows its current progressor while open. TSP’s [recipient checks](../../../lib/services/task-routing.ts) and current file permissions apply. The [shared reminder](../../../lib/services/task-alerts.ts) is an in-app alert, with one per task and recipient in 24 hours. Only the creator can send it.
- [x] Choose `manage_task` with `action: handover`, saleRef and a handover object. Use type request with recipientRef from requestRecipients, title and optional notes and date. Use type nudge with taskRef, recipientRef and version, or update with taskRef, version and the exact changes. Only the person responsible can update progress or status. Only the author can change the wording. Review once in TSP and repeat the same call with its approvalRef.
- [x] For a [general request](../../../lib/services/mcp-task-requests.ts), reconnect with Personal settings and drafts and ask `get_personal_settings` for `taskRequests`. Use its own eligible recipients and versions. Choose operation taskRequest and the same handover options in `preview_change_personal_settings` and `change_personal_settings`. These requests stay with the named person and are separate from the personalTasks list. Verify current coverage. An unavailable assignment needs attention in TSP.
- [x] Permanent deletion has no recovery. Keep it in TSP under the [task removal decision](41-phase2-plan.md#3a-task-removal--deferral-decision-3-code-verified). The restricted role excludes possible promises from the retired integration. Do not offer promotion, deletion or automation of those records.
- [x] Reviewed the disclosure of colleague names, notes and task requests in [light at 360 × 780](evidence/task-requests/light.png) and [dark at 1280 × 960](evidence/task-requests/dark.png). Chromium exercised the real connection page renderer and the menu of choices in the [mcp-connection-review specimen](../../../app/dev/canonical/McpConsentSpecimen.tsx) separately in both themes at both widths. The synthetic director could review who would receive access, read the three options, use Space to choose and reach the decision without sideways scrolling. The phone page scrolls vertically. The specimen has no submission. No new controls or layout changes. These were isolated renders. Repeat in the signed-in app and /dev/canonical on the release revision, including screen reader, device and owner review.
- [x] 127 authenticated local checks covered a file request, a named request, a change of progressor, the 24 hour wait, insufficient permission, prior consent and completion. The earlier concurrency test reproduced two alerts when a browser acted during an older assistant transaction. After fixing the competing writes, 25 database and consent tests passed. In the regression test only the browser alert was saved. Task fields including the date and version stayed unchanged.
- [x] Verified the [private drafts](../../../prisma/migrations/20261231202000_help_task_requests/migration.sql) for W063 finish, W064 retry, W065 finish and W114 finish. The Help and milestone gates, 144 local acceptance checks and 22 focused tests passed. The main action is now available on W063. Finish, restore or delete and finding tasks remain partial while work on other options continues.
- [ ] Verify the consent page and each outcome on the reviewed staging build in both clients with eligible and restricted accounts.

### Starting and marking chases

- [x] Check `get_sale_tasks` for a reminder’s logId and the open chase taskIds. On one permitted active sale, use `manage_chase` with transactionId. For each of the following operations call without approvalRef, check the separate decision in TSP, then repeat that request with its own approvalRef. The [review](../../../lib/services/mcp-chase-steps.ts) binds the current buyer, due dates, matched steps, unavailable selections and any client notice.
- [x] To inspect one reminder, use its chase task ID as historyTaskId with the same saleRef in `get_sale_tasks`. [The drawer query](../../../lib/services/reminder-history.ts) joins earlier tasks for this reminder and applicable enquiry chases. The assistant excludes earlier buyers, private business messages and raw content. It separates a record, draft, queue entry, provider acceptance and confirmed delivery. Use `get_enquiries` for the enquiry movements and avoid counting the same email twice.
- [x] `start_from_log` takes the active logId. [Start the early task](../../../lib/services/reminders.ts) with its current round and assignee and clear the snooze. If already open, reuse that task. This creates no phone log and sends no message.
- [x] `mark_chased` takes selected pending taskIds. TSP advances each once, resets escalation and counts a manual chase. A first chase can create a [signed client portal update](../../../lib/services/chase-echo.ts) and phone notification. Review the recipients and wording. Joint client and solicitor codes skip the notice when the addressee is unknown. Device delivery is unconfirmed. A held review with a client update leaves the tasks alone.
- [x] `mark_steps` takes the milestoneCodes actually chased in a check-in the user has already made. It advances just the matching open tasks without a portal notice. Check skipped selections. This does not send or read a message. The previous `record` option still logs a private phone chase without rescheduling.
- [x] The [work queue](../../../components/reminders/fg/RemindersWorkspace.tsx) runs the reminder engine on mount and when snoozes expire. This is automatic maintenance. Exposing it would let an assistant mutate the whole book by reading a list. Check its effects through tasks and due reminders.
- [x] Passed 19 database comparisons and 135 authenticated local checks. TSP and MCP reused an open task and retained its buyer and assignee. Tests covered a second approval for the same chase, a changed snooze, missing and duplicate steps, the first update, intercepted delivery, UK summer and winter 6 am and losing access after reassignment. The [private proposal](../../../prisma/migrations/20261231195500_help_chase_steps/migration.sql) covers W052 finish. Help and milestone checks passed.
- [x] All 445 focused tests across 63 suites, 143 local acceptance checks and 46 end-to-end checks passed. The tests used disposable data. No email or phone notification was delivered to a customer.
- [ ] Compare the current Hub, both Reminders layouts, signed approval and portal on reviewed staging with both hosted clients. Keep notifications intercepted.

### Retired integration

- [x] The founder confirmed retirement. Exclude chat capture, pairing, imports, chat reads, sends, read receipts and automatic to-dos. The [MCP catalogue](../../../lib/mcp/http/professional-server.ts) no longer offers the reader added in `5ccf818f`. That branch is superseded. The retirement commits preserve historical timeline entries, manually logged contact methods and a manual group setup button. Leave invitation links in TSP. No data was deleted.
- [x] The retirement branch can show [two internal controls](../../../components/todos/PossiblePromisesPile.tsx) when an older suggested task exists, `promotePossiblePromiseAction` and `dismissPossiblePromiseAction`. They can only act on existing records. Picking a date can promote an existing suggestion. There is no new message scan on that branch. Both are excluded from the professional connector. The file task policy excludes suggestions. Personal to-dos also exclude suggestions. A separately approved Client Care callback after a phone call is a different workflow.
- [x] Checked Vercel metadata for `salesprogressor` on 31 December. The app and portal alias the production deployment matching master `e01a155e`. The staging preview is `aa72433f`. Both revisions contain the old service, Connections card and schedules. Vercel listed 53 schedules with the scheduler enabled, including `/api/cron/whatsapp-promises` every 30 minutes from 07:00 through 19:30 UTC, Monday to Saturday, and `/api/cron/whatsapp-cloud-health` daily at 07:00 and 15:00 UTC. No jobs triggered, no credentials, conversations or live records inspected. The listing cannot prove a run processed a message or created a task.
- [x] The production environment name list did not contain the opt-in to process linked agency chats. No values were requested. The code defaults to skipping these messages even if the old agency switch is on. The [synthetic test](../../../__tests__/services/whatsapp-promises.test.ts) created zero tasks in that case. All 11 cases passed on unchanged production source. A separate internal-number path existed. Nothing here establishes any actual usage.
- [ ] **Release hold.** Reconcile the 21 December work on local `chore/whatsapp-retire-cleanup` separately. It removes schedules (`ac2bbeb1`), capture screens (`069bcd0c`), services and remaining controls (`0425c8de`) and old lookups (`6725e9b1`). Require review and release approval. Recheck the built routes, Help, integrations and scheduler after deployment. Never restore retired files from this earlier MCP base.
- [x] The retirement diff from `e3de0e8b` to `6725e9b1` touches 100 paths, including 74 deletions. Seven have also changed on staging. Review the agency and business Connections pages, the main sale page, development settings tabs, LogUpdateModal, middleware and `vercel.json`. Preserve later appointment work. A line comparison found two adjacent changes. On both Connections pages the appointment section follows the cards row. Retire only the chat card and its old checks, keeping appointments. Five other files had no touching changes against the base. The inbox service on this MCP candidate is identical to `e3de0e8b` and must stay deleted on the retirement tree. No merge attempted.
- [ ] Check the later Help registry during integration. The retirement branch predates it. Six deleted paths affect three guides. Retire all four obsolete W035 source links with that guide. W034 still has the file Messages page and eligibility check. Remove only its dependency on the old agency reading room at `app/agent/messages/page.tsx`. W087 still has Sending addresses. Remove its dependency on `lib/integrations/whatsapp/connect-access.ts`. Review both guides with eligible and ineligible accounts on the combined build. Refreshing the file list alone cannot verify their content.
- [x] The [authenticated local file pilot](../../../scripts/mcp-pilot-verify.ts) passed 122 checks and compared eight access cases. The retired tool was absent from both catalogues. Direct requests using an old chat reference were refused with read-only and write access. No document downloaded during those comparisons.
- [x] The full local pilot passed 438 checks with 40 sales reads and 120 tools for sales writes, then 134 with all optional permissions. Covered documents, previous buyers, task permissions and role loss. General and file searches excluded the retired article and the old connection instructions. The revised article was available to eligible readers, including the progression company. All 433 focused tests and the Help and milestone gates passed.
- [x] All 142 local acceptance checks passed, including the revised connection instructions, field limits, private draft replay, existing manual edits and buyer replacement. The isolated MCP server passed all 46 end-to-end checks. Five controller checks covered late startup and shutdown on Windows. One earlier run timed out starting the disposable database. The empty server was stopped separately. After a connection timeout during test sale setup the Windows fixture pool was limited to five connections. The Linux and macOS configuration checks confirmed that those defaults did not change.
- [x] Both signed-in Chromium scenarios passed after rerunning on the local build. See [Agency billing and invoice records](#agency-billing-and-invoice-records) for the separate runs and timeouts. Repeat on the integrated release.
- [ ] Repeat the refusal and inspect the catalogue on one reviewed staging build in hosted Claude and ChatGPT.

**Private Help retirement proposal for January.** W035 is obsolete for all professional roles. The [prior proposal](../../../prisma/migrations/20261230210000_help_mcp_whatsapp_history/migration.sql) invited file users to open a chat and ask an assistant to read it. Withdraw the whole guide (`title`, `answer`, `start`, `finish`, `retry`) without replacement. Retain its history. For W114 `finish`, remove “Sales access includes linked WhatsApp messages.” Summarise the opt-ins and one-use approvals within the 900 character limit for this step. The [private draft](../../../prisma/migrations/20261231193500_help_retired_chat_access/migration.sql) needs owner review. No publication or withdrawal has been made on a running service.

### Review before send

- [x] Ask `get_pending_emails` for `view: updates` and a saleRef. [The file review](../../../lib/services/mcp-confirm-review.ts) uses the connected person's current file permissions, recipient checks and TSP’s actual combined-message decision. Review every recipient, step, schedule, subject and text. Private portal links stay in TSP. The automatic timer continues.
- [x] Use the tray reviewRef with `preview_manage_pending_email` then `manage_pending_email` after one approval in TSP. For `edit_update`, check canEdit and pass the selected recipient’s emailRef, subject and plain text. TSP applies a narrower permission for an individual edit. For `remove_update`, use the emailRef of a removable line. Both halves of a paired event go together. Any merged edit is cleared and the remaining automatic wording is shown before confirmation.
- [x] For `cancel_updates` supply one recipient’s emailRef or the entire batchRef as emailRef. [Shared cancellation](../../../lib/services/confirm-review-queue.ts) records the internal note. Milestones stay confirmed. For `send_updates` review the entire batch. The [file sender](../../../lib/email/milestone-digest-drain.ts) claims each unchanged group, verifies the current recipient and approval and keeps later additions separate. A partial result needs checking in TSP before further action. No claim of delivery.
- [x] All 231 database checks across 22 suites passed, including 42 [single and grouped Send now cases](../../../__tests__/mcp/send-now.int.test.ts). Compared the TSP tray, edited messages, paired event removal and restored wording. Retried after a client, sale assignment, contact address, token or queued step changed. Tested competing claims, a provider failure and another step added during a send. Provider calls were simulated. The [disposable Windows database](../../../lib/mcp/db/canonical-harness.ts) now uses UTF-8 so the actual portal arrow survives a signed review. Its original code page rejected that character in 16 cases. No change to product wording.
- [x] All 433 focused tests passed. Help and milestone checks passed. The [private Help proposals](../../../prisma/migrations/20261231192000_help_client_update_review/migration.sql) cover W070 start, W113 retry and W068 finish. The other linked guides keep their own queue, reminder, timeline, access and sender instructions. The registry, checksums, migration and test database setup add no reader steps.
- [x] All 136 authenticated local pilot checks passed. A second connection cannot reuse approval. New steps invalidate the old review. A paused recipient can be cancelled but cannot be edited or sent. All 139 local acceptance checks passed including repeating the private Help migration, along with 46 local end-to-end checks. The commit hook checks TypeScript.
- [ ] Repeat in Claude and ChatGPT on the same reviewed staging revision. Compare the timer, recipients, portal buttons, note and subsequent email history with the actual file.

### Forecasts and combined reminders

- [x] Use `get_email_activity` with `view: forecast` for estimated Outbox steps and handovers. [The projection](../../../lib/services/mcp-auto-email-forecast.ts) uses the uncached TSP Outbox calculation with the current restricted book. Recheck permissions, sale status, buyer, accessible recipients and outstanding steps. Separate due-today estimates from the queue, history and the steps handed back to people. Narrow by sale, recipient role, search or date. From-date searches omit undated handovers. Check incomplete and truncated flags. Open one projected step with `view: preview`, `source: forecast`, saleRef and emailRef.
- [x] For a single active sale, ask for `view: reminders`. Use the returned emailRef with `view: preview`, `source: reminder` and the same sale. The [Reminders projection](../../../lib/services/mcp-reminder-preview.ts) uses TSP’s automatic chase rules and [shared renderer](../../../lib/services/auto-chase-preview.ts). An active client’s steps for one run may share one email. The preview omits links and HTML. Reading in chat must leave pending tasks and queue entries alone.
- [x] All 23 [next chase database cases](../../../__tests__/mcp/next-chase.int.test.ts) passed. Compared a projected chase on a synthetic file and the combined reminder’s recipient and subject with TSP. Checked earlier buyer details, completion, a changed contact, a snooze, a hold, limits, revoked access, unsubscribing and cross-file references. Opening the current buyer’s preview excluded the old name, private links and earlier steps. No new chase task or email appeared.
- [x] All 134 local `--chase-timeline` checks passed including current file access, filters, preview references and a limit becoming a team follow-up. All 433 focused tests and 138 local acceptance checks passed. The [private proposals](../../../prisma/migrations/20261231185000_help_auto_email_forecast/migration.sql) for W052 and W068 updated the finish text once in two attempts. Help and milestone gates passed. Other linked guides keep their existing sender, ownership, task, reminder and approval rules. The registry, fingerprints and tests add no further user steps.
- [x] All 213 tests in the 22 database suites and 46 local end-to-end checks passed. TypeScript is enforced by the pre-commit check.
- [ ] Compare both layouts and hosted clients on the reviewed staging revision. Check the actual queue and history separately.

### Bell read decisions and page counts

- [x] Ask `get_notifications` for the bell, or use `view: badges` for tasks, enquiries, reminders, chains, completions and What’s new. [Page counts](../../../lib/agent/nav-badges.ts) follow TSP navigation with the connected file boundary. A count uses the current enquiry state without preparing a chase task or loading a solicitor’s contact details. Reading either view leaves the bell, What’s new and tasks alone.
- [x] To mark the whole reviewed bell read, request `markBellRead` through `preview_change_personal_settings`, then `change_personal_settings`. Use the latest `clear.reviewRef`, Personal settings access and a separate decision in TSP. [The review](../../../lib/services/mcp-hub-settings.ts) shows the count and time. It covers unread alerts beyond the first page and preserves history. A changed set of alerts requires a fresh review.
- [x] All 140 local [pilot checks](../../../scripts/mcp-pilot-verify.ts) passed with `--bell`. Fifteen unread alerts in a twelve-item menu were covered by one explicit review. The next alert invalidated it. Using the approval on a different connection or a second time failed. Clearing kept history, phone preferences, the postcode and the separate What’s new date.
- [x] The negotiator’s counts matched TSP. A colleague’s completion and escalation were absent. A fresh assignment brought both into the totals without creating a chase task. Closing the chase removed the reminder and withdrawing access removed the completion. The separate TSP bell and Updates tests still hide earlier file alerts after reassignment.
- [x] 137 acceptance checks passed, including two applications of the [private W013 answer proposal](../../../prisma/migrations/20261231183000_help_bell_clear/migration.sql). Help and milestone checks passed. The other linked guides use the same account and navigation files. Their own settings, roles, notices, permissions and instructions stay unchanged.
- [x] The wider run passed 433 focused tests in 60 suites and 46 local end-to-end checks. No live service was contacted.
- [ ] Repeat in each hosted client on the same reviewed revision. Check the TSP badge, both menu layouts and a second device.

### Immediate chase reminder

- [x] The founder approved counting a successful Send now on 31 December. Before the fix, sending an actual generated digest to a simulated provider once left both the task and contact counts at zero. The reminder date stayed the same and the receipt lacked its timeline link.
- [x] The [shared send operation](../../../lib/services/pending-email.ts) now uses [scheduled chase accounting](../../../lib/email/client-chase-digest.ts) after the provider accepts the client chase. TSP and both assistant paths advance the matching active reminder from the later of today and its existing due date, counting working days to 6 am UK. Shared tasks count once each UK day. The manual escalation counter stays unchanged. An accepted handoff never authorises a second send.
- [x] The [generated digest](../../../__tests__/mcp/next-chase.int.test.ts) now has one receipt, one task count and one contact count. The [Send now checks](../../../__tests__/mcp/send-now.int.test.ts) covered early, overdue and joint sends, address and approval changes, a failed handoff and a paused recipient. An early Friday chase with a two-working-day interval moved to Tuesday at 6 am UK. When the buyer changed during handoff, the sent receipt prevented replay and the sender was told to check the reminder.
- [x] The first seven database suites passed 61 tests. TypeScript, Help review, milestone authority and 136 local acceptance checks passed. The [W070 finish proposal](../../../prisma/migrations/20261231180500_help_send_now_reminder/migration.sql) stays private. W053 still describes the same timeline controls.
- [x] The full run passed all 203 database tests, 373 focused tests and 117 local Send now pilot checks. Interception left the existing schedule in place and made no delivery claim.
- [ ] Repeat the comparison in each hosted client on a reviewed build. Keep all provider calls simulated.

### Planned chase wording and skips

- [x] Agency directors and negotiators use `get_automation_state` with view timeline on a permitted self-managed file. Select the emailRef of one planned chase or stored email event. In `get_email_activity`, request view preview and source timeline. [The service](../../../lib/services/mcp-next-chase.ts) checks the current tab, recipient and buyer round, hides private links and distinguishes a forecast from a saved message. A phone log has no email reference.
- [x] For a forecast with reviewRef, preview and apply `manage_pending_email` with edit_chase, skip_chase, unskip_chase or reset_chase. Editing changes future wording until reset. Skipping affects one occurrence. Undoing that skip keeps the edited words. Reset removes both. The signed-in review identifies the step and recipient. Testing mode leaves the schedule and copy alone. The [app action](../../../app/actions/chase-timeline.ts) and assistant share the renderer and override store.
- [x] 126 local checks with `--chase-timeline` including changed contact, ownership, interception, cross-file rejection and a real distinction between a synthetic delivery receipt and a phone log. All 12 [database cases](../../../__tests__/mcp/next-chase.int.test.ts) passed. The digest builder skipped one run, recorded no chase, then used the edited words. Separate solicitor, initial enquiry and enquiry reply edits left the seller’s wording alone.
- [x] Passed TypeScript, all 195 database cases, 373 focused tests, 135 local acceptance checks, Help gate and milestone authority checks. The W053 finish proposal stays private.
- [ ] Verify both hosted clients. Compare predicted dates and grouped digests separately. Check the [approved follow-up correction](#send-now) for a client chase sent early.

### Send now

- [x] Local baseline with a slow simulated email provider exposed two handoffs for two clicks, late moves and cancellations and attempted sends to paused or changed addresses. The opt-out check already worked. The founder approved fixing these cases in TSP and the assistants.
- [x] Pick one actual pending client email using `get_pending_emails`. Pass its sale, email and review references with `operation: send_now` to `preview_manage_pending_email`. Check the exact recipient, property, schedule and wording in the signed-in review. Apply `manage_pending_email` once after approval. [Send now](../../../lib/services/mcp-send-now.ts) checks the current buyer, named agent or assigned progressor, Auto emails access, permissions and content again. The assistant cannot use this operation to release holds, staff mail, edited digests or separate reviewed retries. Testing mode leaves the original schedule in place.
- [x] TSP and the assistant [reserve one unchanged message](../../../lib/services/pending-email.ts) before the provider call. A second sender, move, edit or cancellation cannot take it. A scheduled digest must claim the complete group. The review tray checks addresses and pauses before a file flush. A handoff does not confirm delivery. If status is uncertain, check the provider and Auto emails before another attempt.
- [x] The local `--send-now` pilot passed 117 checks including separation of connections, signed review, changed copy, a pause, changed address and no release during interception. All 17 [isolated database cases](../../../__tests__/mcp/send-now.int.test.ts) passed including blocked edits, TSP and assistant races in both orders, replay, a simulated error without false history, previous buyer, partial digest rollback and changed contact. No real provider or client was involved.
- [x] Wider checks passed for all 183 database cases, 282 canonical checks, 46 local end-to-end checks, 2,929 app tests and 134 acceptance checks. The private W113 proposal initially missed its previous source name. The corrected migration created three drafts once and released none. The final handoff guard also protects a claimed message from milestone reversal. The 365 focused tests and 17 Send now cases passed again.
- [ ] Repeat in hosted Claude and ChatGPT after review. Check grouped client updates and other message types separately. No live delivery verified.
- [x] See the [approved reminder change and baseline](#immediate-chase-reminder).

### Individual Auto email previews and edits

- [x] Lists continue to omit bodies. Ask `get_email_activity` for `view: preview` with one saleRef and emailRef. Use source queue for a client chase, a step update, ready-to-exchange or completion pack. Use source message for an automated solicitor chase. The [preview](../../../lib/services/mcp-mail-preview.ts) distinguishes stored words, a legacy summary and one step of a digest. It removes HTML and links, excludes staff messages and withheld mail and checks the current buyer. Opening a queue entry needs the narrower TSP detail right. For negotiators that means being the named agent.
- [x] For a future editable client chase only, use the preview’s reviewRef with `preview_manage_pending_email` and `manage_pending_email`, operation edit, subject and replacement plain text. TSP presents the recipient, schedule and proposed wording for a one-time decision. Recheck access and content before displaying the decision and again before saving. Reuse [TSP’s branded renderer](../../../lib/email/queued-edit.ts). Keep the original private action links and date. No immediate send. Interception leaves the original message alone.
- [x] The `--mail-preview` pilot passed 124 checks including a stale review link, mismatched sale, changed buyer, assigned negotiator, connection substitution, withheld mail and old solicitor summary. All 14 [database cases](../../../__tests__/mcp/mail-preview.int.test.ts) passed including the native rendering comparison, preserving the previous links, a concurrent approval, native edit, pause, opt-out, earlier buyer, held job, changed address, missing shell and no attempted send. The wider run passed 166 database tests, 365 focused tests, 118 retry checks, TypeScript, Help and milestone guards. The first acceptance run found a background reminder query during shutdown. The runner now waits for the isolated app queries before closing its pools. All 133 checks passed including reminder completion.
- [ ] Repeat in both hosted clients. Inspect the original branded layout in TSP. Automated forecasts, digest edits, export and the separate file timeline’s sent copy still need checking.
- [x] **Help impact** W068 finish has a [private proposal](../../../prisma/migrations/20261231165000_help_mail_preview/migration.sql). No other change to roles, settings, holds, delivery, retry, moving, cancellation, buyer selection or connection instructions. The shared renderer moved without changing its output. Tests, registry, evidence records and proposal migration add no user steps. Owner review and publication pending.

### Test database shutdown

- [x] The [Windows test runner](../../../lib/mcp/db/canonical-harness.ts) now uses the bundled PostgreSQL controller on loopback. The last two Forecast runs had left a database child holding an output pipe after 120 passing checks. The revised runner exited by itself. Other platforms keep their existing database lifecycle.
- [x] The [approval test runner](../../../scripts/mcp-confirm-jest.ts) checks for an available local port within the existing test range. Seven checks included an occupied listener, an explicit port conflict, an invalid range and a fallback. All 152 database tests passed across 19 suites. Both 120-check Forecast reruns exited cleanly. The 46 checks through the local server also passed after closing its remaining shared database connection before teardown.
- [x] **Help impact** Local test setup and cleanup only. No changes to reader steps, roles, application data, scheduling, hosted verification or release status.

### Monthly fee target

- [x] Use `get_reporting` with `view: exchangeForecast`. The [forecast](../../../lib/services/mcp-forecast.ts) uses the [Files service](../../../lib/services/transactions.ts), current pipeline stages and the signed-in view, restricted again to the connection. It shows 12 UK months, expected exchanges, confidence groups, ranges, cumulative fees, undated files and dates outside the period. Only active files count. Continue with nextOffset for file examples. A personal list still compares against the whole agency’s target.
- [x] An agency director with Business administration can read `monthlyFeeTargetPence` in `get_business_settings` and use `preview_change_business_settings` then `change_business_settings` with `operation: forecastTarget`. The [review](../../../lib/services/mcp-business-settings.ts) shows both amounts in pounds and pence. Zero and removal are separate choices. A new value in TSP invalidates an earlier decision. No change to agreed fees, billing or invoices.
- [x] Local `--forecast-target` checks include a director, negotiator, business owner and assigned progressor. Confirmed the effect of percentage and fixed commission, referral fees, the client rate card, edited dates, personal filtering, a lost assignment, other people’s files, invalid amounts, missing permission, altered and repeated requests. The enquiries step changed the confidence group and kept the fee total. Passed 120 forecast checks, 122 completion checks, 452 focused tests, 282 canonical and 131 acceptance checks, TypeScript, Help and milestone guards. Two Windows pilot runs needed cleanup of their own isolated database child after all assertions had passed.
- [ ] Compare the Forecast screen with the same files in both hosted clients, including monthly and cumulative values and each refusal. Separate Analytics views still need comparison.
- [x] **Help impact** W076 finish has a [private proposal](../../../prisma/migrations/20261231163000_help_forecast_target/migration.sql). The Files restriction only narrows the assistant’s read. Unrelated sales, Completions, role, settings, message, connection and invoice instructions remain unchanged. Tests, registry, decision records and draft migration have no separate reader steps. Owner review and publication pending.

### Failed client email retry

- [x] Use `get_email_activity` with `view: problems` for the permitted Auto emails book. A queue error can supply a `reviewRef`. Use `preview_manage_pending_email` and `manage_pending_email` with `operation: retry`, `saleRef`, `emailRef` and the same reference. Check the recipient, original wording and earliest working window privately in TSP. Each retry needs its own approval.
- [x] [Retry checks](../../../lib/services/mcp-mail-retry.ts) cover client chases, step updates, ready-to-exchange and completion packs on active sales. Refuse changed addresses, earlier buyers, pauses, cancellations, opt-outs, bounces, provider handoff, another agency, another connection and a different message. No release of an assistant hold, failed solicitor message or staff mail. Testing mode records the held decision and leaves the original failure untouched. A live retry only requeues the original item. A blocked retry at dispatch stays unsent.
- [x] The local `--mail-retry` pilot passed 118 checks including shared controls. All 14 [database cases](../../../__tests__/mcp/mail-retry.int.test.ts) passed with the provider mocked. Concurrent approval use requeued the original item once. Two worker reads produced one mock send, one timeline entry and no claim of delivery. Rechecked the ordinary worker, grouped confirmations, file flush and manual Send now after a change to the recipient. The reserved-address check, 152 database tests in 19 suites, 357 focused tests, 282 canonical checks, 130 acceptance checks, TypeScript, Help and milestone guards passed.
- [ ] Verify the review, unchanged error and absence of external delivery in each hosted client on staging. A general Send now action is separate from retry. Do not turn on live delivery for testing.
- [x] **Help impact** W070 retry has a [private proposal](../../../prisma/migrations/20261231160000_help_mail_retry/migration.sql) for eligible senders. Shared instructions for files, moving mail, correspondence, connections, reminders, alerts and other roles are unchanged. Tests, registry, review records and migration add no reader steps. Owner review and publication pending.

### Survey access

- [x] After a confirmed survey, use `prepare_email`, `preview_email` and `send_email` with `saleRef` and `surveyAccess`. Choose seller, buyer, keys or other. Only other accepts an optional note. Add `scheduledFor` if needed. The [TSP draft](../../../lib/services/survey-email.ts) supplies the address, level, visit, firm and buyer. Check the full message and any phone number shared with both recipients in TSP. Use the separate approval for this email only. For free editing, open the composer in TSP.
- [x] The [local pilot](../../../scripts/mcp-pilot-verify.ts) compares all four choices with TSP. Only the current buyer’s booked quote and date apply. Recheck after a buyer change, opt-out, bounce, altered phone, visit, firm, connection or message. A provisional visit, a send date after the appointment or an unavailable buyer copy cannot be approved through the assistant. Queued messages are held in the test environment.
- [x] A [signed-in action test](../../../__tests__/mcp/survey-email.int.test.ts) with a simulated session initially copied a contact with no buyer round on a replacement file. It now excludes that contact and their phone. A legacy sale without a buyer round still uses its own contact. Another agency cannot open the draft. After a test port conflict, all 138 database cases in 18 suites passed on a clean port. The original booking pilot’s 123 checks are separate from 136 survey access, 128 ordinary compose and 130 linked move checks. TypeScript, 251 targeted tests, 282 canonical checks, 129 acceptance checks and the Help and milestone gates passed.
- [ ] Check both hosted clients and the signed-in review on the reviewed staging build. Confirm the seller’s number appears only when chosen, delivery remains intercepted and the buyer copy is current.
- [x] **Help impact** W039 start and W067 start have [private proposals](../../../prisma/migrations/20261231153000_help_survey_access/migration.sql) for file editors and eligible senders. Existing file selection, correspondence and connection instructions remain unchanged. Tests, registry, review records and draft migration add no reader steps. Owner review and publication pending.

### Direct bookings

- [x] A file editor can check saved firms or the current buyer’s quotes with `preview_manage_booking` using PM9 and `options`. Only the names and references needed for selection return to chat. Use `preview_milestone_confirmation` and `confirm_milestone` for a [new appointment](../../../lib/services/mcp-direct-booking.ts). Review the date or desktop valuation, access, level, firm, quote decisions, any selected reminder and expected messages in TSP. Emailing the surveyor is a separate action.
- [x] Two failures on synthetic sales reproduced in TSP. An old mortgage offer blocked the new buyer’s valuation email and the old buyer was included when preparing a survey message. The later delivery check would have stopped the old buyer’s email. The founder approved checking the current buyer at preparation too. The [database tests](../../../__tests__/mcp/direct-bookings.int.test.ts) now check dates and firm names in rendered mail, current versus previous offers, held notices, changed addresses, retry, provisional release, push recipients and the morning reminder. No external messages or changes to existing sales.
- [x] `--direct-bookings` passed 123 local checks including common controls. Tested other agencies, inactive firms, saved and typed contacts, keys, a desktop valuation, changed buyers and quotes, approval reuse and outcomes on competing quotes. A synthetic test server originally omitted the saved connection. Its sign-in now creates one for the test account so the normal permission checks run. TypeScript, 2,930 regular tests in 268 suites, 135 database tests in 17 suites, 282 canonical checks, 46 local server checks, 128 acceptance checks, the Help gate and the milestone authority check passed.
- [ ] Recheck eligible and refused users, exact recipients, appointment and quote status in reviewed staging and both hosted clients. Check outsourced diary and current buyer after replacement.
- [x] **Help impact** W039 finish has a [private proposal](../../../prisma/migrations/20261231150000_help_direct_bookings/migration.sql) for file editors. Existing confirmation, correction, reversal, reminder, buyer replacement, portal, email queue and connection instructions still apply. Test fixtures, monitoring metadata and the draft migration add no reader steps. Owner review and publication pending.

### Mortgage steps

- [x] The founder approved the correction after a synthetic switch from cash reopened only the application. Both [TSP options](../../../app/actions/milestones.ts) and the [assistant approval](../../../lib/services/mcp-mortgage-steps.ts) use [one transaction](../../../lib/services/mortgage-steps.ts). In `preview_reverse_milestone` and `reverse_milestone`, select a skipped PM5, PM6 or PM11 and specify `mortgage.offerAlreadyReceived`. No offer means application, valuation, then offer. An existing offer fills the missing steps in order and excludes those retrospective entries from time estimates. Genuine confirmations retain their dates. One audit entry. No client email or bulk update.
- [x] Six [database tests](../../../__tests__/mcp/mortgage-steps.int.test.ts) exercised the signed-in actions with simulated sessions. Started from each skipped step and confirmed that application and valuation unlock the next step. Checked an existing offer, double click, another agency and removal of pending step notices while retaining delivered and unrelated entries.
- [x] `--mortgage-steps` passed 119 local pilot checks including shared controls. A conflict on step three rolled back all earlier writes. Changed buyer, altered offer answer, wrong connection, exchange, earlier approval and concurrent saves were checked. Deposit and exchange readiness updated. Retested after a completed run left its test process open. The repeat exited cleanly. TypeScript, 2,931 regular tests across 268 suites, 120 database tests, 282 canonical checks, 127 acceptance checks, the Help gate and the milestone authority check passed.
- [ ] Recheck in TSP, Claude and ChatGPT on reviewed staging. Compare the deposit and exchange steps, reminders and timeline with the same file before and after. Test consent expiry, a replacement buyer and an unrelated sale.
- [x] **Help impact** W037 finish has a [private proposal](../../../prisma/migrations/20261231143100_help_mortgage_steps/migration.sql) for file editors. W036 confirmation, W039 booking, W040 exchange and W050 reminder instructions still apply. Supporting tests and review records add no reader steps. Owner approval and publication remain separate.

### File progress

- [x] `get_sale_milestones` reports the overall file percentage and each side’s percentage, individual weights, missing records, eight stages, forecast dates and the board position. It reuses the [file’s weighted calculation](../../../lib/milestones/progress-percent.ts) and [stage resolver](../../../lib/milestones/display-stages.ts). An expected date is separate from an event. An empty denominator shows 100% without implying a sale completed.
- [x] The isolated `--file-progress` run passed 115 checks including common controls. Compared all stages and percentages with TSP’s own file data and calculation. The weighted example had five completed steps out of 36 and showed 40% overall, 50% seller and 38% buyer. Three stages were in progress together. The board used the furthest of them. Tested a skipped stage, cash funding, override precedence, the first unsettled stage, missing records, another agency and a previous buyer’s offer.
- [ ] Check the same file in hosted Claude and ChatGPT. Separately, a synthetic cash buyer changed to mortgage through TSP’s reversal service without an offer reopened the application only. The valuation and offer stayed not required despite the dialog describing the mortgage steps as reopened. The founder approved restoring the three steps in order or recording all three when the offer is already in. See the [W037 fix](#mortgage-steps). No existing data changed.
- [x] **Help impact** W038 finish has a [private proposal](../../../prisma/migrations/20261231141700_help_file_progress/migration.sql). Existing file selection, fees, status, buyer replacement, confirmations, reminder actions, timeline, automation and alert steps are unchanged. Tests, review metadata and the draft migration have no separate reader instructions. Owner review pending.

### Expected search results

- [x] [Search dates](../../../lib/services/mcp-search-dates.ts) show up separately from the result date in `get_sale_milestones`. Use `preview_manage_booking` and `manage_booking` with PM13, `expect_searches` and a date, or `clear_searches` with no date. Each change needs its own approval. Only the open current buyer row can be edited. The [write guard](../../../scripts/check-milestone-authority-writes.mjs) permits precisely that date field. It still rejects a second write, any extra field or a state change.
- [x] The local `--search-dates` run passed 120 checks including common controls. Compared TSP, the assistant and the progress data for both clients. Winter and summer follow-ups stayed at 6am UK. A Saturday return stayed visible while the chase moved to Monday. Existing snoozes and previous chase timings were preserved. Clearing restored the order date and configured working-day grace period. Tested buyer change, completion, stale approval, date swap, invalid date, different connection and another agency. No email was queued.
- [ ] Hosted checks pending. Confirm the visible date, guarded approval and next reminder in both clients against the same staging file.
- [x] **Help impact** W036 start and W038 start have [private proposals](../../../prisma/migrations/20261231140000_help_search_dates/migration.sql). W039 appointments, W026 fees, W028 holds, W029 replacement buyers, W050 and W051 reminder actions and W065 alerts have no changed instructions. Tests, guard classification, registry and draft migration add no reader steps. Owner review pending.

### Linked move reminders

- [x] Use `prepare_email` with one current contact and `reminder` set to `onward` for the seller or `related` for the buyer. [Preparation and delivery checks](../../../lib/services/mcp-onward-mail.ts) follow the file card’s setup and update choices. Use `preview_email` with the subject, body and `nudge` including any lead edit. Check the named recipient, sender and wording in TSP. Use `send_email` only after a fresh signed-in approval. Pending reminders can be cancelled from the sender’s scheduled list. A held message has no sent entry.
- [x] The `--onward-mail` run passed 130 checks including common controls. Tested stale templates, recipients, audience switches, missing and renewed portal access, former buyers, incomplete and abandoned moves, opt-out, bounce and replay. Compared the text with TSP’s builder using a synthetic link. Only the final send gets the live link. The queue and file history have a placeholder. [Mock delivery checks](../../../__tests__/mcp/composed-delivery.test.ts) cover suppression, failure, interception and success. The separate compose run passed 128 checks. No external delivery.
- [ ] Review on staging in both clients. The [email catalogue](../../../lib/command/email-catalogue/registry.ts) groups file messages by the responsible business. The [native reminder](../../../app/actions/onward.ts) currently omits the audience switch when sending. The assistant checks it at preparation, approval execution and dispatch. Leave the native button unchanged pending founder review. Confirm staging interception and inspect only synthetic correspondence.
- [x] **Help impact** W022 start and W067 retry have [private proposals](../../../prisma/migrations/20261231134700_help_onward_mail/migration.sql). W016 sale entry, W031 correspondence, W048 check-ins and W114 consent have unchanged steps. Registry metadata, reviews, tests and migration need no other reader actions. Owner review pending.

### Matching one person

- [x] [Linked people](../../../lib/services/mcp-linked-people.ts) uses TSP’s [portal match](../../../lib/services/portal-twin.ts) and [team rules](../../../lib/services/progressing-team.ts). Ask about unresolved clients with `get_chain_checkins` and `matchPeople`. Use `match_person` in `preview_grow_chain` and `grow_chain` for one explicit pair. Only a current eligible buyer and seller on facing sides of two live files can be chosen. No portal token is loaded into the tool. TSP shows the two addresses, names, emails and portal effect. Each pair needs its own approval.
- [x] The local `--linked-people` run passed 121 checks including common controls on synthetic files. Both directions were tested. Confirmed identity persisted after a name and email change. Simultaneous approvals in opposite directions produced one pair and no new mail. No overwriting stored links, automatic matches, other roles, former buyers, foreign files or ambiguous branches. The saved decision cannot transfer to another connection, person or direction.
- [ ] Hosted tests pending. Check existing auto-matches and fallback to read-only progress on a reviewed build. Inspect the client view with portal access enabled and disabled. The TSP picker itself remains unchanged.
- [x] **Help impact** W025 start and W045 start have [private proposals](../../../prisma/migrations/20261231133400_help_linked_people/migration.sql). W022, W046 and W048 have no change to tracker, invitation or check-in steps. Other approval screens, grants and roles are unchanged. Registry, tests and migration introduce no additional reader instructions. Owner review pending.

### Linked sale reports

- [x] All four tracker views, confirmations and undo paths matched the [shared TSP service](../../../lib/services/onward.ts) on synthetic files. The [local pilot](../../../scripts/mcp-pilot-verify.ts) passed 126 checks including common controls with `--linked-sales`. The seller buying onward removes No chain. Opening the buyer’s related sale left the flag alone. A buying side needs its own purchase method. Both sides share tenure. Changing to cash named the mortgage confirmations before clearing them. Checked prerequisites, dependent steps, required dates, desktop valuation and the limits on keys and surveyors.
- [x] Checked a claim by another agency, a changed neighbour, two branches at the same position, an abandoned tracker and another connection. Two directors approved the same step. Concurrent saves left one step, one check-in and one history item. Undo cleared both linked records. No new milestone or email on the main sale.
- [ ] Check the integrated pages, completion cascade, claim reconciliation, person matches and client nudges. Repeat with both hosted assistants.
- [x] **Help impact** W022 finish and W048 finish have [private proposals](../../../prisma/migrations/20261231132000_help_linked_sales/migration.sql). Connection, movement and invitations in W045 and W046 are unchanged. The registry, decisions, tests and migration add no other reader steps. Owner review is outstanding.

### Hold details verification

- [x] Used the [local pilot](../../../scripts/mcp-pilot-verify.ts) with `--sale-outcomes`. The run passed 165 checks including status, exchange, diary, assignment and common controls. On a standalone sale, read the open hold as a read-only user. The start date, buyer, sale status, reminder state, due date and queue did not change after separate date, reason and clear decisions.
- [x] Past, impossible, mixed, no-change and unrelated requests were refused. A moved date invalidated a pending reason change. A different connection or date could not use the decision. Concurrent reason requests saved once. Resuming closed the hold, cleared the current list and blocked a previously approved extension.
- [ ] Compare the Hub review list, both assistants and TSP after integration, including an expired review and a hold without a planned return.
- [x] **Help impact** W028 finish has a [private proposal](../../../prisma/migrations/20261231130500_help_hold_changes/migration.sql). Existing file search, buyer change, fee, reminders, chasing, timeline and email control steps are unchanged. Registry links, scripts and review metadata have no separate user steps. Owner review remains open.

### Client settings verification

- [x] The [local pilot](../../../scripts/mcp-pilot-verify.ts) passed 120 checks with `--client-settings` including common access checks. Checked an agency running its own sale and an assigned progression business member. An agency on an outsourced sale, an unrelated agency and a former assignee could not change the file. The MCP uses current buyer records. An earlier buyer and an unlinked buyer on a file with a current round were unavailable.
- [x] Checked one buyer, the file switch and the agency’s separate policy with the real email eligibility function. Turning the file switch back on preserved the individual pause and the organisation's block. The seller’s chase choice stayed unchanged. The preview in TSP showed the address. A different contact, session, combined property change, repeated approval or changed setting could not use the decision.
- [x] Verified both sides using the real portal data service. Hiding the buyer card left the dates and the seller card untouched. A synthetic portal update addressed only seller contacts. Explicit show, hide and follow the default required separate approvals. A changed default invalidated review. Verified the audit user and that no email was queued.
- [ ] **Founder review of the existing display** The [drawer](../../../app/actions/automation.ts) names the agency default. On an external business file the [client portal](../../../lib/services/portal.ts) actually uses the progression business default. Tested with the agency off and business on. The MCP returns both values and identifies the one the portal uses. Neither existing TSP behaviour was changed. Also compare legacy contacts with no buyer round before sign-off.
- [x] **Help impact** W071 finish and W090 finish have [private proposals](../../../prisma/migrations/20261231125500_help_file_settings/migration.sql). File search, ordinary property edits, referral fee, timeline and task instructions remain unchanged. No separate reader steps arise from registry links, review records, test scripts or the draft migration. Owner review in Command is outstanding.
- [ ] Check the actual consumer and professional pages on the integrated revision and both assistants.

### Needs filing verification

- [x] Confirmed independent Personal settings and drafts permission with explicit disclosure in the connection screen. Earlier account consent must be renewed. Sales-only access and the default settings overview reveal no Needs filing list. A personal read grant can list the subjects, display names, dates and current suggested sales on eligible cards. Message text, provider IDs and cached suggestions stay out of that list. Changed workspace, another owner, an inaccessible sale and a negotiator losing access each prevented access or filing.
- [x] The [local pilot](../../../scripts/mcp-pilot-verify.ts) passed 120 checks including common controls with `--unfiled-mail`. A changed body stopped review. A different grant, destination, dismissal or selection could not reuse approval. Concurrent requests produced one copy of each message with the right direction and author. Another folder’s copy did not duplicate the activity. A matching subject could not combine unrelated sales. Single and thread dismissals left the sale alone. Reconnecting Outlook stopped an approved fallback before save. No outgoing message.
- [x] **Help impact** W072 finish and W114 finish have [private proposals](../../../prisma/migrations/20261231124500_help_unfiled_mail/migration.sql). Existing templates, tasks, settings, support, client and staff instructions are unchanged. The approval display, session binding, evidence links, review records, migration and checks add no other steps. Owner review in Command is outstanding.
- [ ] Verify provider originals and attachments separately, including a client-specific connection and an unavailable mailbox. Repeat on the reviewed staging build in each client.

### Composed email verification

- [x] Checked the people offered for an accessible sale and the absence of former buyers, other agencies and raw email addresses in the choices. The approval in TSP lists the actual sender, recipients, subject, message and time. For a single contact it also binds the selected milestone.
- [x] With threading off the conversation was unavailable. With it on, the selected To group matched the previous message. Changing the conversation, text, copies, connection or time invalidated the decision. The saved reply headers matched. A change to the delivery address, a bounce, an opt-out, tampering or a revoked connection held back the message.
- [x] One scheduled item still appeared once in both lists after a retry. Only the sender could cancel it with a separate decision. Both lists then cleared. The [local pilot](../../../scripts/mcp-pilot-verify.ts) passed 128 checks including common controls with `--compose-mail` and interception. Seven [simulated delivery checks](../../../__tests__/mcp/composed-delivery.test.ts) covered successful dispatch, holds and refusals. No external message.
- [ ] Verify attachment approval, role variations, actual provider delivery and linked replies with designated test mailboxes. Repeat in each hosted client after review.

**Help impact** [Private draft proposals](../../../prisma/migrations/20261231122300_help_composed_mail/migration.sql) for W067 finish, W031 finish and W113 finish. Automatic mail, tracking and account setup retain their own rules. The evidence links, review records, tests and migration add no separate user steps. Owner review in Command remains open.

### Chain setup verification

- [x] Checked an unlinked sale against TSP’s own setup list. Both assistants use the same MCP operations. The director and the negotiator responsible for the file could see the option. A different agency, an existing chain, revoked access and an unapproved change were refused. A seller buying onward, a related sale, a sale funding the purchase and cash from proceeds each blocked confirmation.
- [x] Confirming and reopening each need a fresh signed-in approval. Changed client answers invalidated an existing proposal, even when No chain became eligible again. With two simultaneous requests, one succeeded, the other reported a duplicate and TSP recorded one private audit note. A subsequent dependency resurfaced the sale in the queue. Reopening cleared the old confirmation.
- [x] Created a chain with the first neighbour, located it in the workspace, inserted a placeholder and moved it in both directions. Compared the actual order and checked the top boundary. A note and a chase have separate effects. Recording one step did not imply exchange readiness. Confirming all nine steps and reversing it were separate from confirming the end of the chain. No new outbound email was queued.
- [x] Reproduced a mixed sale and link in the local pilot before the guard. An ordinary chain operation now checks the chosen link belongs to the current chain before preview and execution. The signed-in test tried to add a placeholder, record a note and a step, request a share link and remove a neighbour using the other sale. The requests left the chain unchanged. Removing the correct placeholder required a separate approval and the order was repacked. The final local chain run passed 136 checks including common access and connection checks.
- [x] A separate sale can join an existing chain after approval. The earlier approval binding tracked the destination only. It now checks both chains, addresses, ownership, claim state, the source sale and current buyer. A synthetic sale gained its own neighbour after a proposal to link a single sale. The old approval left both chains separate. A new preview and approval joined the four links, including that neighbour, without queuing an email. The service checks the reviewed state again in its write transaction.
- [ ] Recheck shared claims, branches, stale invitations and concurrent moves on the integrated revision. Test assigned and wider roles, navigator visibility and both hosted clients after review. Use `--chain-setup` with the [signed-in pilot](../../../scripts/mcp-pilot-verify.ts) for the disposable local checks.

**Help impact** [Private draft proposals](../../../prisma/migrations/20261231114200_help_chain_setup/migration.sql) for W045 finish, W046 start and W048 start. W044 creation and W047 invitation acceptance have no new steps. The service also supports W029 and W032. Only the chain growth code changed there. The replacement buyer process and portal invitation instructions are unchanged. Recheck guide evidence in Command on the reviewed revision. Registry metadata, review records and the private draft migration have no additional reader steps. The existing page and file restrictions remain. Owner review is outstanding.

### Browser evidence for the trial

On 31 December, a synthetic director signed into local TSP with a second factor and connected an SDK client. These screenshots show the actual signed-in pages. The database and accounts were disposable.

- [x] [Chase timeline](evidence/january-trial/manual-chase.png). The assistant recorded one contact and retried it. The SDK and the file showed one manual record, no email action and no delivery badge. The timeline separated it from the scheduled follow-up. The first rendered summary mixed zero sends with “1 by you”. The approved wording now identifies one team chase and zero automatic chases.
- [x] [Client Care approval](evidence/january-trial/care-review.png). The phone proposal showed the number privately in TSP. “Keep unchanged” applied to email. The earlier preview mentioned a new address even when only the phone changed. A new email address now triggers that warning. The signed-in approval saved the phone once. Chat received contact presence flags.
- [x] Checked the 41 and 121 sales tool lists without import. The separate import-enabled pass listed 42 and 124 and created one reviewed synthetic sale. The owner scenario restricted a void invoice to PDF access. Payment and reversal required independent approvals. The installed Claude Code CLI connected locally. No provider payments or native chat prompts were run.
- [ ] Repeat on the reviewed staging build and in each hosted assistant. Compare both sides, earlier buyers, a hold, a real test email and the team count. Verify the narrower and wider role variants.

**Rendered review** Chromium desktop at 1280 × 960, work on the existing Chase detail subtitle and the wording in the existing generic approval page. The file detail belongs to `ChaseTimeline` (`chase-detail-panel`). Its ordinary text is local to that composition. No reusable control, style, layout or interaction changed. The review separates a manual record from a future send. The phone field and the unchanged email are grouped in the same signed-in decision. Current-revision visual approval and full light, dark and narrow-screen evidence remain open.

**Browser diagnostics** The first Canonical screenshot lost its iframe during hydration. Reacquiring it and checking the choices again before and after capture passed. The first active test reminder had no corresponding step, so the timeline correctly omitted it. The fixture now includes the available mortgage step. In `/dev/canonical`, `mcp-connection-review` showed three options without a live form and `client-invoices-ledger` used example actions only. The development gallery still logged hydration mismatches. Earlier navigation also logged aborted requests and JSON parsing errors. Recheck on the matching deployed build. External requests were blocked intentionally, including Stripe.js. Neither payment setup nor external delivery was exercised.

**Help impact** Private [W053 and W061 finish proposals](../../../prisma/migrations/20261231112100_help_review_wording/migration.sql) explain team chases and unchanged contact fields. Only the owner can approve and publish.

### What still blocks a trial

**1 January 2027** Test a reviewed staging revision with disposable data before enabling real operations. No hosted outcome has been checked. Keep the remaining workflow work visible even if a limited trial goes well.

| Area | What still needs checking |
| --- | --- |
| Coverage | Review the partial workflows below, the unmapped actions and the API list. Examples include finishing setup, step corrections, joining and moving chains, mail delivery and attachments, connected mailbox search and billing changes. Retain the signed-in boundaries for passwords, verification, payments and per-document consent. |
| Integration | Review the cumulative branches in order. Compare both the local checkout and the remote staging branch again. Keep the unrelated work intact. Resolve the differences with the owners on an integration branch after review. |
| Safety | Run the Help gate, milestone checks, full tests and browser flow on that revision. Check old and current buyers, revoked access, no real sends, private documents, approval reuse and business separation. The owner reviews private Help changes separately. |
| Both apps | After explicit staging approval, verify the exact deployed commit. Use the [same exercises](#staging-exercises-for-each-native-client) separately in Claude and ChatGPT. Record the visible result in TSP, including refusals and delivery evidence for each. Keep real email delivery and payments disabled in the trial. |

**Local comparison at 11:07 UK time** Remote staging was `25cea00e`. Local staging was `a3373d76` with additional work in progress. Compared common-base, MCP and local contents using temporary copies, including uncommitted edits. Twelve files were touched on both sides. Five combined cleanly as text. Seven had conflicting edits. This comparison made no changes to staging.

| Conflicting files | Recheck on the integrated revision |
| --- | --- |
| `app/actions/transactions.ts`, `components/transaction/IntroCallDrawer.tsx` | Sale setup, introductory calls and notes. Check both sides, the current buyer, fresh approvals and client visibility. |
| `app/dev/canonical/acceptance-ledger.ts`, `app/dev/canonical/discovery.ts` | Retain both sets of entries. Run the Canonical governance test and check the affected examples in the browser. |
| `lib/command/help/decisions.jsonl`, `lib/command/help/reviewed.json`, `lib/command/help/workflows.ts` | Keep each decision, current guide dependencies and reader restrictions. Review changed files against the combined content. Recheck draft evidence and the Help gate. |

The other shared files were `__tests__/canonical-governance.test.ts`, `app/dev/canonical/page.tsx`, `lib/sale-intake/create.ts`, `lib/sale-intake/settings.ts` and `lib/services/transactions.ts`. They still need behaviour checks after integration.

## Local evidence and outstanding decisions

**No staging or production deployment.** The sales-only catalogues have 40 and 120 tools. With New sale enabled and all three additional permissions, an eligible director or owner can request 44 reads or 134 tools including 37 previews and 53 actions. An agency already enabled for historical migration has one additional read and two additional write tools. A tool can support several guides or just part of one.

| Local runs on 30 and 31 December | Verified result | Limit |
| --- | --- | --- |
| Jest | 2,920 passed in 267 suites on trial checks, including the two inventory checks | Includes workflow inventory, relisting and the restriction on direct application database imports. |
| TypeScript | Passed on trial checks. | Recheck after integrating. |
| Database integration | 114 of 114 in 15 suites on reminder completion. Includes the 24 Support checks. The earlier intermittent results are recorded below. | Current account required to open approval details. Includes incorrect account and invalid form submission. |
| Canonical MCP | 282 of 282 on reminder completion, including the two earlier wake failures. The 10,504-file sweep took 984 ms. | Includes broker and solicitor assignment refusal, restricted writes and one-use approvals. See the [portfolio investigation](#portfolio-read-investigation) for earlier timeouts. |
| Local acceptance | 116 passed on trial checks | New proposals stayed private, including a second application and unchanged edited or released history. The directory and page shortcut runs each lost a local database connection once. Both passed on a standalone rerun. |
| [Authenticated pilot](../../../scripts/mcp-pilot-verify.ts) | 438 checks passed on Client Care contacts with all 41 sales reads exercised and 80 sales changes or proposals refused on a read-only grant | Includes release SQL checks. Selected writes, refusals and saved outcomes. Simulated object storage. No real messages or payments. |
| Separate file comparison | **8 of 8 agree on file alert privacy** | Initial run failed 4 scenarios. Two TSP feeds, ten MCP file checks and two narrower email checks per scenario plus denial tests below. |
| [Local HTTP end to end](../../../scripts/mcp-e2e-verify.ts) | 46 of 46 on reminder completion. OAuth, scope, human approval, effects, independent recipients, retries and reporting. | Local queue only, external connections blocked. Earlier runs with forced interception failed five queue checks. The corrected retry check now proves a real retry. See [clearing a reminder](#clearing-a-reminder). |
| Claude Code | The installed CLI connected to the local server with the temporary grant. | Connection health only. No hosted chat, prompt or model action. |
| [Chromium with a local SDK client](../../../e2e/mcp-auth-roundtrip.spec.ts) | Passed sign-in and second factor, consent cancellation, sales catalogues of 41 and 121 tools, optional catalogues of 43 and 135, bell menu and badge, own sending address, reviewed CRM request and profile change, independent email and phone saves, agency script approval and reset, saved preferred broker and fee review, approved personal email template, reopened draft, held email, reviewed replacement, replay refusal and retrieval of the former buyer’s archive and a separate [existing sale import](#existing-sale-import), owner invoice record and reversal with separate approvals, PDF-only void menu, personal creation and edit, paged sale search, Enquiries, both completion lists and Auto emails History and Problems. [Both scenarios passed](#browser-evidence-for-the-trial) on the trial checks branch. Compared the manual chase with the file and completed a one-time Client Care phone change. Also exercised an agency with historical import enabled. Checked all seven page shortcuts in the keyboard and phone-sized menus, the signed-in bell response and the Updates page data. A hidden alert was absent on both screens while the permitted alert appeared. | Neither native client has been verified. Real provider storage and file rendering remain open. |
| Help and safeguards | Help review gate and milestone authority checks passed. | Private Help proposals require owner review on the matching build. Guidance was not published. |

**Before the Support correction.** On Auto emails the first database run passed 108 of 110. The Support unread count was still one immediately after marking read. A pipeline reset test skipped two untouched prospects after a rollback. Both compare timestamps. The whole database run passed on a fresh synthetic database with unchanged code. On the next branch the prospect check failed again. An isolated 24-sample local test compared the application and database timestamps. In all 24 cases the prospect had a saved timestamp up to 7 ms later than the subsequent plan and the plan skipped it. In 21 cases the message time was up to 6 ms later than its subsequent read mark and the message still counted as unread. This reproduces both failures on this machine. It does not establish the frequency on staging. Keep both checks. The separate Command prospect reset still needs investigation before release.

On file alert privacy, [the Support check](../../../__tests__/mcp/support-m1.int.test.ts) at line 258 failed again. The expected unread count was 0 and the result was 1. The prospect test passed on this run. The repeat on the same code passed 110 of 110. See [the correction and repeat checks](#shared-support-read-receipts).

**W051 reminder timing before the correction.** The [application service](../../../lib/services/reminders.ts) removes the snooze immediately but sets the due time to 6 am UK. The [assistant](../../../lib/mcp/repo/canonical-chase.ts) says the chase is live again now. Two [canonical checks](../../../scripts/mcp-canonical-verify.ts) assume a woken reminder counts as due and awaiting regeneration immediately. On the 31 December run at about 1 am neither condition held. Separate disposable checks one second before, at and one second after 6 am in December and July reproduced both sides of the boundary. The founder approved keeping the schedule and reporting the due time accurately. Check both sides of 6 am.

Exercise both paths with `node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/mcp-timing-verify.ts`. This [diagnostic](../../../scripts/mcp-timing-verify.ts) uses a disposable database. It reports local timestamp differences, checks the 6 am boundary and includes a later control. It also requires the shared read marker to match the saved message. Before the correction a repeat observed 13 skipped prospects and one unread message out of 24. Every occurrence coincided with a timestamp inversion. Both later controls passed. Help impact is evidence only. The timing diagnostic does not change the app or product guidance.

Run the [original local checks](61-january-pilot.md) plus the file comparison, sale outcomes, bell checks and existing sale import. Suites overlap. Recheck the integrated candidate. The browser left stale generated route types in the disposable Next cache. Regenerate the route types before checking TypeScript if this recurs.

### Consent screen review

The [browser check](../../../e2e/mcp-auth-roundtrip.spec.ts) signs in as a synthetic director. It checks the same form as the [Canonical specimen](../../../app/dev/canonical/McpConsentSpecimen.tsx) at `/dev/canonical?view=components#mcp-connection-review`. Each option is clear by default. Space toggles the focused choice. The [360 × 780 phone view](evidence/optional-permissions/light.png) with personal access and the [1280 × 960 desktop view](evidence/optional-permissions/dark.png) with all three choices fit horizontally. The phone page can scroll vertically. The specimen cannot submit. Physical devices, screen readers, staging and founder review remain open.

One local repeat returned HTML on registration. The next run gave the correct JSON and status 201, then passed the real form, approval and sales checks. The only subsequent failure concerned the separate development gallery toolbar. The clean repeat passed the browser test in 1.1 minutes, including the [Canonical example](evidence/optional-permissions/canonical.png) with all three choices clear. Browser tests block external requests, including Stripe. They give no evidence of live delivery or payment.

### Review branches in order

Use these after the [earlier stack](61-january-pilot.md). The last branch in this table contains the cumulative work. Keep the permission comparison blocking through independent review.

| Branch under `mcp/jan04-` | Commit | Scope and constraints |
| --- | --- | --- |
| professional-workflows | `1dc51f5e` | Live checklist, role and tool inventory |
| document-approval | `3c3a4911` | Per-document approval tied to the file, current buyer, exact document version, account and connection. Trial limit 3 MB. An interrupted download needs fresh approval. |
| file-handover | `1c79046e` | Introductions, move details and keys. Keep costs in TSP. |
| pending-mail | `b8b32c15` | Move future pending emails or cancel a pending message. Held, claimed and assistant-controlled messages stay separate. |
| client-care | `9927db39` | Due sides, individual intervals, pause, defer, resume and a recorded callback with a linked task |
| access-verification | `19c1cbb1` | Repeatable file comparison, including removed access and drafts |
| file-stickies | `9a80a59c` | Read, add, edit, fold and remove shared sticky notes after review. Moving and resizing remain in TSP. |
| milestone-guard | `1f456c1d` | Limit direct metadata writes to the PM14 expected date and the provisional booking flag. Retain the authority check. |
| workflow-evidence | `a8d65a25` | Trace dynamic imports, page actions and API paths. Record remaining gaps. |
| file-permissions | `e10d8e29` | Current file and approval checks at discovery, signed-in review and execution. |
| replacement-buyer | `c572f786` | Single replacement, signed-in approval each time, old buyer and queue checks. Joint buyers, transfer and memorandum remain in TSP. |
| history-and-guidance | `d7b5e174` | Historical people, milestones and messages. Published Help and audience-filtered product updates. |
| suppressed-email | `596170c1` | Separate suppressed messages from sends in the feed, totals, last contact, history, milestone coverage and the scoped assistant activity read. |
| optional-permissions | `181f541d` | Separate personal, administration and support choices. Every change in those areas requires its own signed-in review. |
| portfolio-access | `51d2c996` | Resolve organisation-wide permission once per statement. Preserve individual checks for everyone else. |
| chase-settings | `2da13016` | Agency switches, enquiry streams, client timings, individual reset, hand-back limits and three presets. The existing schedule on each sale stays in place. |
| notification-choices | `b242113f` | Independent email and phone alert choices in TSP and through personal access. |
| welcome-call | `92be3bd3` | Review, set and reset personal and agency welcome call scripts. Reconnect to share talking points. |
| hub-preferences | `2b73d55b` | Personal weather location, forecast, What’s new status and a separate review to clear the dot. |
| composer-templates | `548591b0` | Private and company reusable email templates, current-buyer preview and visibility reviews. |
| client-agencies | `94ca9486`, `5998044f` | Owner client list, contacts, access, rate cards and archiving. Verified Help checksum for the exact approval review entry. |
| sale-drafts | `1057e3d6` | Author’s New sale drafts. Start, review, amend and discard. Submission stays in TSP. |
| whatsapp-history | `5ccf818f` | Superseded. Exclude this review branch from release. |
| preferred-partners | `3a63dff0`, `0c625fb6` | Director-only settings, linked cases, referral terms and private solicitor notes. |
| sale-outcomes | `1d652cb4` | Saved outcomes for status, survey, valuation, exchange, completion and partner checks. Directory selection blocked. |
| sender-status | `27e271f1` | Personal address checks and owner checks for default and active client senders. Setup stays in TSP. |
| agency-requests | `58b456bd`, `385f6e88` | Agency CRM interest and director responses to incoming business requests. |
| notification-bell | `11a63d6f` | Align the assistant with TSP’s notification bell. Retain stricter file restrictions and leave read state alone. |
| existing-sale-import | `26cf1b5c`, `2db0669c` | Enabled agencies only. Review one self-managed historical import with confirmed dates and paused client emails. |
| invoice-ledger | `d761ee7a` | Business owners can check issued invoices, totals and schedule. Reconnect to opt in. |
| draft-memo | `48c8e38f` | Share one current draft memorandum after approval. Check any suggested edits separately. |
| directory-choices | `1b6d45aa`, `7ac44d0d` | Check new solicitor and broker selections in TSP and connected assistants. |
| invoice-status | `4b52df91` | W099. Correct the completion reminder and protect cancelled invoices. Allow owners to record or undo a payment. |
| personal-tasks | `b1d756cf`, `a9080511` | Find and manage your own personal to-dos without a sale. Each change requires approval. |
| planned-completion | `41b5a014` | Change or clear a planned date after exchange with fresh approval. |
| file-updates | `fbcdcb11` | Read recent Updates across permitted files and filter by day, type, side and stage. |
| mail-history | `692d3935` | Search Auto emails history and check problems across permitted files. |
| enquiry-queue | `5ee3101d` | Use the Enquiries page filters and order in chat, including Just mine. |
| enquiry-actions | `45183d79` | Review enquiry notes and reminder dates. Limit the history to the current round and distinguish failed chases. |
| timing-checks | `4a836d0c` | Reproduce early reminder and storage time differences in a disposable database. No app behaviour changes. |
| completion-diary | `e218c8da` | Separate exchanged sales, completed records and TSP performance samples. |
| sale-search | `43ad9ccd` | Find all accessible results across pages, narrow by status or own and assigned files. |
| page-shortcuts | `5f74449b` | Find Search shortcuts and explain access to Reminders and New sale. |
| file-alert-privacy | `ac6febb5` | Hide notifications for inaccessible files in the bell and Updates. Preserve personal tasks and history. |
| support-read | `8b5f05bf` | Mark only the last reviewed Support message and keep later replies unread. |
| reminder-due | `608296ef` | Report the 6 am UK boundary and support selected snoozes and extension. |
| chase-timeline | `7be01bfe` | Read the Chase timeline on eligible agency files and distinguish a manual record from a delivery receipt. |
| property-edits | `7200cbf9` | Correct an address or agent fee after separate review. Verify saved sale settings and profile access. |
| manual-chase | `c1a3d02d` | Correct the manual chase label, show the reminder count and check working dates. |
| reminder-completion | `0d77982c` | Bind the selected pending task and both dates to review. Exercise a genuine interrupted notification. |
| care-details | `0125b9bf` | Review the current buyer or seller with their joint contacts before saving the group. |
| trial-checks | `58d2fe7c` | Compare the reviewed details, in-file Chase screen and SDK replies in a local browser. |
| chain-setup | `9576e77e` | Review the No chain decision and reopening, then compare the saved chain, check-ins and position. |
| compose-mail | `9702d3a7` | Check recipients, prior conversation and send time, then review cancellation against the queue. |
| unfiled-mail | `0fb64fc7` and `dea09462` | Review an owner’s remaining mail, the exact sales offered and the saved direction or dismissal. |
| client-settings | `ac1c54ae` | Check step emails and the buyer and seller key dates against both sides of the portal. |
| hold-details | `864d2351` | Change or clear the current hold review date and reason independently. |
| linked-sales | `1a77c6cd` | Record linked property progress on both sides. |
| linked-people | `2a028a2c` | Review the same person on two adjacent live files. |
| onward-mail | `6cdbd8a8` | Review one reminder for a client’s other move. |
| search-dates | `c4d7ec34` | Show, set or clear an expected search results date. |
| file-progress | `8b6ec4b3` | Explain weighted progress and parallel stages. |
| mortgage-steps | `c6902982` | Change from cash to mortgage and restore the three steps together. |
| direct-bookings | `b7c255f6` | Book a survey or valuation, check quotes and contact only the current buyer. |
| survey-access | `595d1a27` | Prepare the surveyor’s access instructions and copy the current buyer after separate approval. |
| mail-retry | `303c246f` | Review and requeue an unsent client email after an error. |
| forecast-target | `6ebabeb4` | Read predicted exchanges and compare them with the agency’s monthly fee target. Directors can set or remove it. |
| test-db-shutdown | `b42ad5e4` | Stop Windows test databases cleanly and check availability before starting. |
| mail-preview | `ff5228c3` | Read a permitted Auto email and separately approve edits to a future client chase. |
| immediate-mail | `2796168a` | Send one eligible client email with separate approval and the same recipient checks as TSP. |
| chase-controls | `c7eda597` | Open one Chase timeline forecast or receipt and separately review a lasting edit, one skip, undo or reset. |
| chase-count | `1f0fd20d` | Record the provider receipt and follow the scheduled chase rule after Send now. |
| bell-clear | `3e660958` | Separate page counts and bell alerts. Mark the reviewed bell read only on explicit request and approval. |
| email-forecast | `a5f3cfbb` | Distinguish projected Outbox chases, handovers and combined Reminders previews from the queue. |
| update-tray | `5c54fc94` | Review a sale’s client updates together, edit one email, remove a paired update, cancel or send the reviewed batch. |
| local-startup | `e6fdb1f4` | Limit concurrent Windows test connections and stop the disposable database after late startup. |
| withdraw-whatsapp | `e2e8c4e6` | Withdraw the retired chat tool and supersede its earlier pilot. Block release while the source branches disagree. |
| manual-chases | `b154df31` and `3ffc8b5f` | Open an early task and compare Mark chased, a private log and marking steps after a manual check-in. |
| task-requests | `51c004a5` and `c3bd080a` | Review task requests, reminders to colleagues, progress, completion and routing after a handover. |
| own-connections | `322cebe7` | Check agency setup and personal mailbox status. Review a reset of personal chase wording. |
| sale-setup | `953c1183` | Check the existing File setup list, protect missing facts and recover one supplied detail before exchange. |
| automation-overview | `1a0ef57c` | Compare email totals and coverage, explain pauses and show configured chase times only in eligible accounts. |
| agency-billing | `142b55ab` | Compare the live agency total and pending credits against recorded UK-month invoices. |
| mail-scope | `661838dd` | Keep the Outbox preference private to the authorised actor. |
| exchange-fees | `ade63584` | Review the exchange fee on one authorised file and separately approve the answer to TSP. |
| account-destinations | `c73623c1` | Give the right TSP destination without handling credentials, private links, account changes or device decisions. |
| client-onboarding | `84804ace` | Review new managed clients and requests to independent agencies. Require the current owner and keep account setup links private. |
| invoice-settings | `31f596a9` + `83e454f2` | Review one client invoice setting while keeping tax details, payment details and free text in TSP. The second commit identifies the verified Help checksum only. |
| expected-exchange | `fce77179` | Check and change an estimate, review the other managed sales and show the exact portal notice. |
| support-file | `5373d58b` + `354237a9` | Show attachments on shared support conversations and require separate approval to share each eligible file. The second commit records the verified Help checksum. |
| help-feedback | `56509c62` | Submit a separate text issue or suggestion and rate the exact published Help version. Keep optional browser analytics in TSP. |
| agency-introductions | `c65c95c8` | Review incoming agency introductions as the business owner. Keep discovery restricted. |
| email-suggestions | `4e7927bf` and `ce618148` | Review one stored suggestion from an incoming email. The second commit identifies a verified Help source checksum. |
| activity-privacy | `5faeb206` | Hide private progression activity from agency accounts across the connector. |
| activity-threads | `5977da30` | File activity notes, logs, replies, reactions and author corrections. |
| activity-alerts | `86f3840a` | Only alert the requested original author and eligible named colleagues on the current discussion. |
| activity-sharing | `fdb05748` | Explicit conversation sharing, portal audience and reviewed delivery. |
| client-updates | `961fb702` | Read saved client updates and distinguish the final record from alert delivery. |
| file-summary | `098aa9a8` | Read the saved summary and approve an AI refresh for this file. |
| email-signatures | This candidate | Preview personal and client sign-offs and approve changes and tests. |

**Help impact** covers private proposals for the connected assistant, file notes and documents, introduction calls, key collection, automated emails and Client Care. The [migration history](../../../prisma/migrations) records stable guide IDs, changed keys, versions and previous words. Review evidence with eligible and restricted users. The file boundary proposal updates the finish step in W010 and W114. The replacement proposal updates the same step in W029 and W114. The read tools update W015, W029 and W114 (finish) and W111 (answer). Additional private proposals cover W010 and W065 (finish) and W016 and W017 (retry). Existing file-list filters stay unchanged. Email outcomes update W068 (finish) and W070 (retry).

### What the new opt-ins allow

Leave individual boxes empty to decline them. An existing sales connection has no added access. A connection can only request options that appear in its authorisation request. Refreshing cannot add an option. The connection must still belong to the same person, role and organisation. A sales read-only connection can read only the selected areas. Every change to the selected areas on a write-enabled connection needs its own link and signed-in decision.

| Choice | Implemented in this candidate | Still open |
| --- | --- | --- |
| Personal settings and drafts | Start or resume your own New sale drafts and update property or contact details. With sales changes enabled, share one attached memorandum after a separate approval. Check personal to-dos with no sale. Review each creation, edit, completion or reopening in TSP. Read your own profile, sending addresses and current notification choices. Change one profile field, one email or phone alert, retention emails or the Client Care reminder default after approval. Ask specifically for your welcome call script, weather location, What’s new status or personal and shared template library. You can create and change personal templates and duplicate a shared one. Each change needs a separate review. | Sign-in, photos, device registration and test pushes stay in TSP. |
| Business administration | Agency directors and enabled progression owners can inspect their own team, change file visibility for an eligible colleague and change portal defaults. Agency directors can set or reset the agency welcome call script and manage preferred partners, referral terms and private solicitor notes. Directors can review and respond to incoming business requests. Both can manage company email templates. Switching template visibility needs both personal and business access. Both can review six automation switches, client reminder schedules and changes to their organisation’s name. Owners can also set invitation mode and time visibility, manage client relationships, review eligible contacts, change client rates, check business or client sender status and check the client invoice ledger. Use a separate review to record payment or undo a recording error. | Invitations, staff departures, billing, client branding and file exceptions need independent work. |
| Support | Shared organisational conversations, new text requests and replies. Marking read affects the team. Agency directors and negotiators can register CRM interest after a separate approval. TSP-only notes and file contents are excluded. | File attachments, production push and both hosted clients remain open. |

The [authenticated pilot](../../../scripts/mcp-pilot-verify.ts) checks the three single grants, the combined reads and writes, direct-call refusals, refresh and role changes. It also checks a stale profile, grant mismatch, concurrent support replies, file access on a live connection, a second organisation, business settings and the progression flag. These observations do not certify every variant.

**Help impact** for this branch covers the finish step of W077, W080, W083, W090, W096, W097, W100, W101, W105, W107, W108 and W114. The [private proposal](../../../prisma/migrations/20261230183100_help_mcp_opt_ins/migration.sql) includes the current and proposed words, release, evidence, audience and reason. The owner reviews and publishes separately. The [nullable grant column](../../../prisma/migrations/20261230181600_mcp_opt_ins/migration.sql) must exist before using this candidate. Leave existing values empty.

### Portfolio read investigation

The 10,504-file work queue exceeded the 5,000 ms transaction limit on two repeat runs at 5,154 ms and 5,417 ms. The earlier successful run had taken 43,930 ms for the whole sweep. The [new statement-local checks](../../../prisma/migrations/20261230190200_mcp_scope_reads/migration.sql) reuse the same live membership function. An organisation-wide answer applies only to the matching agency or business. Assigned access, different firms and other cases still go through the individual file check. Both the demo and draft restrictions stay in place. No results are cached between requests.

On the same disposable database, three sampled 500-row sales queries took 3,196, 1,877 and 146 ms with the original predicate, then 41, 23 and 10 ms with the candidate. Both versions returned identical ordered IDs for the full director file list. These are local measurements under variable load. Keep the existing 60-second whole-book and 5-second transaction checks. The verification script applied the new policy twice and compared nine sets of ordered file IDs against the previous policy under the restricted role. Both agency directors, the assigned progressor, mismatched accounts, an absent actor and the remaining control cases agreed. The second full sweep ran alongside the authenticated pilot. No change to customer instructions.

### Automatic chasing

Personal settings access allows professionals to inspect and propose a change to their own Client Care reminder frequency. An individual buyer or seller arrangement takes priority. A newer edit invalidates the approval. The local pilot checked preservation of individual plans, email and phone choices.

Directors can change six agency switches. The enquiry switch covers both raising enquiries and replying. A director or eligible business owner can adjust an active client step, reset that step, change the default number of unanswered reminders, or choose Responsive, Steady or Gentle. A preset turns eligible steps back on and replaces their timing overrides. It leaves the master switch alone. The approval lists the affected steps. Existing sales retain their saved schedule. Shared platform rules stay outside the professional MCP. The pilot checked all six agency switches, the three business schedules, activation and reset, invalid values, stale proposals and the saved schedule on an existing sale. An initial approval contained an arrow the local database could not store. Current and proposed timings now use separate rows.

**Help impact** covers the finish step in W059, W089 and W100. [Private Command proposals](../../../prisma/migrations/20261230190300_help_mcp_chasing/migration.sql) require owner review and separate publication.

### Independent email and phone choices

The [signed-in browser check](../../../e2e/mcp-auth-roundtrip.spec.ts) switched off the buyer or seller confirmation email on a synthetic account. The confirmation phone alert stayed on, the new file phone alert stayed off and the morning digest stayed off. After reloading, TSP showed the same choices as the assistant. A separately approved phone change left email choices alone.

The [same save operation](../../../lib/agent/notification-prefs.ts) now preserves other choices when switches are saved together. There is no bulk change to existing accounts. TSP cannot infer preferences lost in earlier saves. The local pilot changed each of five email choices, the separate retention email setting and seven visible phone choices with Personal settings permission. It also checked four simultaneous changes, refusal of a hidden option, a member’s isolation from their owner and access when the business feature is disabled. Each change needs its own signed-in review. Device registration, browser permission and sending a test remain in TSP. Changing a personal alert leaves client email pauses alone.

**Help impact** covers the finish step of W083 and W107 in [two private proposals](../../../prisma/migrations/20261230192500_help_mcp_alerts/migration.sql). Check signed-in agency and business roles and device behaviour on staging. Only the owner can approve and separately publish.

### Welcome call scripts

The local browser test checked the longer consent text with [personal access on a phone](evidence/welcome-call/light.png), [three options on desktop](evidence/welcome-call/dark.png) and the [inert Canonical specimen](evidence/welcome-call/canonical.png). These are local synthetic fixtures. The second factor and approval used the real TSP pages. The new wording fits without horizontal scrolling at both widths. The director approved the full wording, read it back in Account and reset the team script in TSP. The assistant read back the restored default. The pilot checked the negotiator’s own copy, hidden team administration, old consent, reordered points, length limits and a reset after a change of default.

The [script settings](../../../lib/services/mcp-welcome-call.ts) use TSP’s priority order. The file drawer shows a personal copy first, otherwise the agency version, otherwise the TSP default. A team change preserves personal copies. Resetting a personal copy adopts the team or TSP version at the time of the review. A different reset destination invalidates that review. Only an agency director can change the agency version. Script settings do not record a call or change a file.

The optional permission text now names scripts. Earlier optional connections must reconnect. Existing sales-only connections keep their access. Ask specifically for `section: "welcomeCall"` using Personal settings for your current script or Business administration for the agency version. Normal settings reads omit the script. Each edit or reset needs separate approval in TSP. Review the full list, order and notes. TSP allows up to 12 points and requires a title or wording for each point.

**Help impact** covers W030 retry, W091 finish and W114 finish. The [private proposals](../../../prisma/migrations/20261230193800_help_mcp_welcome_call/migration.sql) need review against real accounts and separate owner publication.

### Hub preferences

The [phone](evidence/hub-preferences/light.png), [desktop](evidence/hub-preferences/dark.png) and [Canonical](evidence/hub-preferences/canonical.png) reviews show the updated consent. The postcode is named before connection. No optional areas are selected initially. The gallery’s cookie notice is partly visible below the specimen. The signed-in browser test checked both widths and keyboard selection again. The local pilot used a simulated forecast and exercised no location, an unavailable provider, a rate limit, a rejected postcode, a change while the forecast was loading, and a newer announcement before marking seen.

The [Hub settings service](../../../lib/services/mcp-hub-settings.ts) checks the connected user. The settings overview omits the weather postcode. A request for the weather section uses only the location that person saved. The [Hub forecast](../../../lib/weather/resolve.ts) distinguishes a missing provider, missing location and a failed lookup. The assistant rechecks permission and the saved postcode after the forecast returns. A separately reviewed change can set or clear the location. Approval does not guarantee a forecast. Connections made before the latest optional wording need new consent.

Reading published product updates leaves the What’s new dot alone. With Personal settings access the assistant can check the dot or propose clearing it. The approval is tied to the most recent visible announcement and the user’s previous read time. Clearing the dot leaves the notification bell and outstanding tasks alone.

**Help impact** covers W014, W015 and W114 finish in [three private proposals](../../../prisma/migrations/20261230195000_help_mcp_hub_settings/migration.sql). Owner review and separate publication remain open.

### Reusable email templates

The local browser checked the [360 × 780 phone view](evidence/composer-templates/light.png), [1280 × 960 desktop view](evidence/composer-templates/dark.png) and [inert Canonical specimen](evidence/composer-templates/canonical.png). Both live permission forms fit horizontally and keyboard selection worked. Earlier optional connections must reconnect. One local run timed out during sign-in. The repeat waited for six labelled boxes and filled each one. It passed both factors, reviewed the exact personal template and audience and found it in TSP with the buyer placeholder preserved.

The pilot checked the personal and company libraries as a director, negotiator, business owner and member. It verified that changing a private copy leaves the company original intact. The preview used the replacement buyer, identified missing exchange and completion dates, and refused an inaccessible file, another agency and a draft. The tests checked approval wording, visibility, changed templates, hidden feature settings, removal and the outbound message count. No email was sent.

Use the [template library](../../../lib/services/mcp-email-templates.ts) through the emailTemplates section. The personal list includes your own and your company’s shared templates. The business list contains only shared templates. Request the message by reference. Ask for a preview on a file you can open to resolve the current principal clients, agent, address and dates. Missing values remain marked. This does not send email or change the sale.

A duplicate is always your own copy. You can change the name without replacing the message. The assistant accepts plain wording and TSP’s six placeholders. Replacing the message resets its formatting. Use TSP for rich formatting, the signature preview and automated email copy. Only a director or external business owner can manage shared templates. Moving between personal and shared visibility requires both permissions. A change to personal visibility returns access to the original creator. Each write requires a separate approval. Changes since review invalidate the decision.

**Help impact** covers W088 finish, templates.share answer and W114 finish. The [private proposals](../../../prisma/migrations/20261230200500_help_mcp_composer_templates/migration.sql) require review and owner publication.

### Client agencies

Local Chromium checked keyboard selection, initially clear choices and horizontal fit at [360 × 780 in light mode](evidence/client-agencies/light.png) and [1280 × 960 in dark mode](evidence/client-agencies/dark.png), plus the [inert Canonical example](evidence/client-agencies/canonical.png). The browser used the agency director. The HTTP pilot covered owner permissions and saved outcomes.

The pilot checked a removed link, stale approvals, activation of a new main contact, file access changes during a live connection, an independent agency’s restricted contact list and a disabled business feature. All four rate types left the existing sale agreement untouched. The hosted checks remain open.

The [client service](../../../lib/services/mcp-client-agencies.ts) requires an enabled external owner with Business administration. Reconnect to include client agencies, contacts and rates. Ask for clients, then use a client reference for details. Select a single change and check the named agency in TSP. Every change needs an individual decision.

Active and on-hold sales prevent removal. An archived relationship keeps its terms and sale history. Reinstate it before making other changes. Only a pending agency set up by the business can be renamed. An independent agency controls its roster. The owner can see directors and agents on the business’s own files, excluding drafts and demonstrations. For a managed agency, review contact names, colleague file access, pending colleague removal, reinstatement or a main contact change before setup completes. Invitations and login addresses stay in TSP.

Each rate review lists the amounts, including every tier. New assignments use the saved agreement. Existing terms stay on their sale. Setup links, signing in to a mailbox and payment details stay in TSP. The source has a client feature switch action with no matching live control found. Keep it out of the assistant pending evidence.

**Help impact** covers W093, W094, W095 and W114 finish. The [private proposals](../../../prisma/migrations/20261230203300_help_mcp_client_agencies/migration.sql) require owner review and publication.

### Private New sale drafts

Local Chromium checked the [phone consent at 360 × 780](evidence/sale-drafts/light.png), [desktop consent at 1280 × 960](evidence/sale-drafts/dark.png) and [inert Canonical specimen](evidence/sale-drafts/canonical.png). All choices started clear and keyboard selection worked. One local repeat stopped before browser login. A clean rerun passed the full flow and showed the approved property and £254,000 in New sale. No live sale was submitted.

The pilot checked a second creator, a member and owner in the same business, two conflicting revisions, joint contacts, duplicate email and invalid phone refusal, preserving attachments, invalid storage ownership, a disabled feature and a completed draft. Removing and restoring the client preserves the draft while invalidating the earlier approval. No sale, live contact or message was created.

Choose Personal settings and drafts on a new connection. With the [New sale journey](../../design-system/ADD_SALE.md) enabled, get_sale_drafts lists only the author’s unfinished intake records in the same agency or progression business. Ask for one draft to see its property, funding and people. [Ordinary sales access](#file-access-release-check) still excludes drafts. Earlier connections receive no new permission.

The [draft service](../../../lib/services/mcp-sale-drafts.ts) uses separate approval for each new draft, property edit, person edit and permanent discard. It checks the saved revision and the current client list. Another edit, loss of the client or a completed sale blocks a stale request. Keep invitation recipients with custom copy, final checks, handover, creation, uploads and deletion of attached or older drafts in TSP. Legacy transaction drafts and the newer intake table have different ownership and cleanup paths. The older saveDraftAction and discardDraftAction remain open. The shared request helper for `/api/agent/sale-intake` falls outside the literal route count below.

**Help impact** covers W018 answer and W114 finish. The [private proposals](../../../prisma/migrations/20261230205000_help_mcp_sale_drafts/migration.sql) remain for owner review.

Earlier mapped chat checks are superseded by the [retirement decision](#retired-integration). Prior catalogue and browser counts below describe the revisions tested.

### Preferred partners

Business administration now lists a director’s preferred broker and recommended solicitors. A specific firm shows eligible cases. A solicitor profile also shows its shared handlers and the agency’s private note when a sale links the two. The [service](../../../lib/services/mcp-partners.ts) uses the Partners page’s All or Mine choice and branch restriction together with the stricter file rule. It excludes demos and drafts. A recommendation on its own gives no access to a property or a note.

[Broker settings](../../../app/actions/brokers.ts) create a fresh firm and contact for each replacement. The assistant must name the current preference first. [Solicitor settings](../../../app/actions/solicitors.ts) reuse shared firms and handlers. New handlers appear in the shared directory. Fees and notes stay with the agency. Each addition, replacement, change of fee or VAT treatment, note edit, clearing or removal needs its own signed-in review. Removing a preference keeps the firm, people and existing file agreements. Renew optional permissions before sharing these records.

The first database suite could not bind to the default local port. The rerun on port 5468 passed all 110 tests. The authenticated pilot exercised two agencies using a common solicitor. The second agency’s fees, notes and address stayed private. It checked the All and Mine choice, firm name, closed access to a note and its review when the only associated file became a draft, reused an existing handler, refused a wrong-firm handler, excluded a demo, and changed the broker twice while keeping existing referral fees. The first run reported 360 passes and left an idle test process. A repeat with diagnostics exited successfully after 360 passes. The idle process was stopped after its database closed. Run the pilot separately from TypeScript while investigating.

The local browser checked the opt-ins at [360 × 780](evidence/preferred-partners/light.png) and [1280 × 960](evidence/preferred-partners/dark.png) and opened [Canonical](evidence/preferred-partners/canonical.png) with all three options clear. Keyboard focus and the full text were visible. The narrow page scrolls vertically. The director approved a preferred broker with a £125.50 fee including VAT and found the saved firm on Partners. Physical devices, screen readers and owner review remain open.

**Help impact** covers W075 finish and W114 finish. The [private proposals](../../../prisma/migrations/20261230212000_help_mcp_preferred_partners/migration.sql) require owner review.

### Sale outcome checks

Run `node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/mcp-pilot-verify.ts --sale-outcomes` against the disposable fixture. The [pilot](../../../scripts/mcp-pilot-verify.ts) exercises the HTTP handler with synthetic identities. It activates the stored review in the test harness and checks the saved records. This mode passed 158 checks including 50 specific to these outcomes. It shares setup and access checks with the standard pilot. Do not add their counts together.

- W028 checked a planned return date, hold and resume, withdrawal and restoration of an active reminder for the same buyer. A withdrawal on a chain without a reason was refused. Splitting a live chain still needs its own test.
- W039 checked a changed appointment after approval, a provisional survey, collecting keys, rescheduling with the diary held and a desktop valuation without a visit. Another buyer’s provisional row stayed unchanged.
- W040 and completion.confirm used a self-managed sale with prior steps ready. Exchange completed both sides and kept completion separate. A second connection, changed completion date and replay could not repeat the approved operation. Both sides and the sale closed. Outstanding steps, outsourced billing and live delivery remain open.
- W025 and W074 checked directory search as director and negotiator, returned fields and valid buyer-side selections. See the comparison and retest below.
- W034 used a filed inbound email in the pilot and the eight file comparisons. Separately, the [canonical integration run](../../../scripts/mcp-canonical-verify.ts) checked W046 with an unapproved attempt, one approved invitation held for delivery, replay, share link creation and revocation. Additional links to that suite in the table identify the exact subsets checked on the preferred partners build.

**Original directory comparison.** Before correction, a separate synthetic comparison could select a demo solicitor or a solicitor or broker who worked at another firm. Approval showed identifiers. A direct lookup could return demo people. No message was sent.

**Directory retest on the review branch.** The [same save operations as TSP](../../../lib/services/professional-assign.ts) and [MCP assignments](../../../lib/mcp/repo/canonical-professional.ts) reject a demo person, a demo firm and the wrong firm. Approval shows both names. Renaming before review or moving firms after approval invalidates the proposal, even after moving back. A rejected assignment leaves the sale, fee, history and referrals alone. The [shared check](../../../lib/services/professional-selection.ts) also runs on new sales, draft submission and replacement buyer details. A buyer-side clear left the pre-existing seller selection unchanged. A broker firm without an adviser stayed available. A stale buyer assignment could not replace the new selection. Test each form separately on staging.

W025 `retry` and W074 `finish` have private proposals pending owner review. Broker demo flags are new. Older unmarked people and firms remain for review before rollout. No existing records were reclassified by name. No new directory grants or changes to who can edit a sale. The broader regression run found one test expecting only an agency filter for a preferred broker. It now also requires the new firm and contact demo filters. All six targeted partner and inventory checks passed.

The mapping for saveBrokerReferralAction covers broker identity only. The [action comment](../../../app/actions/transactions.ts) suggests a narrower progressor role than the [form](../../../components/brokers/BrokersSection.tsx) and the [assignment service](../../../lib/services/professional-assign.ts). Keep the existing permission checks. Confirm the intended distinction during role review. No new fee or clear operation is claimed.

**Help impact** for sale outcome checks is evidence only. No customer instructions or application behaviour changed in this test run.

### Personal sending addresses

With Personal settings and drafts selected, ask about your own sending addresses. `get_personal_settings` with `section: "sendingAddresses"` checks the current account, its agency domain and each saved inbox separately. It omits revoked addresses and does not include teammates. Use the returned offset for the next 25. Check [Account, Connections, Sending addresses](../../../app/(account)/agent/account/connections/page.tsx) and finish verification in TSP. Status alone does not identify the sender on an individual sale.

### Business sender status

A progression business owner with Business administration can ask for the business sender or the sender saved for a specific active client. Use `get_business_settings` with `section: "sender"`. Include `clientRef` for a client override. The [owner check](../../../lib/services/mcp-client-agencies.ts) runs on each request. The [business default](../../../app/api/agent/settings/sender/route.ts) and [client setting](../../../app/api/agent/clients/[agencyId]/sender/route.ts) are separate. An empty client setting stays empty here. A message may use a fallback. Inspect its delivery record before reporting what actually happened.

The result includes the saved address, verification state and method, and domain checks where present. Setup, codes, domain records and credentials stay in TSP. This read never starts verification. Existing connections with optional access must reconnect to share these settings.

The pilot checked a director and negotiator in the same agency, a verified domain with a pending inbox, a removed domain, expired and revoked inboxes, pagination, external owners and team members. A second business at the same client could not fill the first business’s empty address. Removing the client immediately stopped access. Reinstatement showed the saved address. Provider records, verification material and mailbox details stayed out of the results.

The first Chromium run timed out on returning from second factor. Two orphaned disposable PostgreSQL workers were stopped after checking the parent processes and start times. A separate rerun passed in two minutes. The read-only connection returned the signed-in person’s work address and the browser opened Sending addresses in Connections. The opt-ins remained separate and could be selected by keyboard in [light mode](evidence/sender-status/light.png) at 360 × 780 and [dark mode](evidence/sender-status/dark.png) at 1280 × 960. [Canonical](evidence/sender-status/canonical.png) had no choices preselected. The narrow view scrolls vertically. No physical device, screen reader or native client was tested.

**Help impact** covers W087 title, answer, start and finish, W102 start and W114 finish. The [private proposals](../../../prisma/migrations/20261230214500_help_mcp_sender_status/migration.sql) require owner review.

### Property and personal details

- [x] **W022 and W024** Use `preview_amend_sale_details` with a complete address and approve in TSP before `amend_sale_details`. Preview and save a price separately. The [signed-in pilot](../../../scripts/mcp-pilot-verify.ts) with `--property-edits` passed 127 checks. It covered a flat address, price history, a managed freehold, shared ownership, a share of freehold, three purchase methods and reverting to freehold. The first standalone run hit a page refresh error after saving. The connector now checks the consumed approval and stored settings before reporting success.
- [x] **W026** Directors and negotiators with file access can review a fixed selling fee in pounds or a percentage with the VAT setting, switch between them and separately clear the fee. A different VAT setting, connection, reassignment or intervening edit cannot reuse that approval. The solicitor and broker amounts stayed unchanged. Four saves left four internal audit notes. Both progression owner and staff could see the assigned file without access to this fee.
- [x] **W105** A progression member approved each change to their name, job title, phone and direct mobile. Clearing the optional mobile left the owner's profile untouched. A one-character name, photo and sign-in address received no approval. The main pilot also tested changed values, changed connection, reuse and a concurrent TSP edit.
- [ ] Recheck the page refresh, checklist effects, fees and individual approvals on staging in both clients. Check prior earnings and referral handling independently.

**Help impact** [Private W024 and W026 finish proposals](../../../prisma/migrations/20261231101500_help_mcp_property_edits/migration.sql) explain complete addresses and fee changes. No profile instructions changed.

### Client Care contact details

**W061** Choose one active sale and the Buyer or Seller side using `get_client_care`. Its review reference changes when the side changes. Check which fields are present with `get_sale_contacts`. The assistant cannot read a client’s stored email address or phone number from either list. Omit a field to keep it untouched. Use `update_contacts` on `preview_manage_client_care` and then `manage_client_care` after the person checks the change in TSP.

- [x] The [pilot](../../../scripts/mcp-pilot-verify.ts) ran 189 checks with `--care-contacts`. Added the first person on an empty side and edited two current joint buyers. Each needs a name plus an email or phone. An explicit empty field clears it. Adding just a phone preserved the stored email.
- [x] Refused a former buyer, the opposite side, a repeated ID, missing details, a change during review, a different connection and an altered phone number. One of two concurrent submissions succeeded. The other side and former buyer stayed unchanged. A conflict on the second person rolled back the first person and the Activity entry.
- [x] Two test corrections. The initial approval label contained an arrow the Windows test database could not store. Used words. A read-back check then expected a client email address in chat. Both lists correctly withheld it. Checked presence indicators through MCP, values directly in the fixture, two private audit entries, unchanged portal links and no queued invitation.
- [x] The [wider pilot](../../../scripts/mcp-pilot-verify.ts) confirmed an assigned progressor could add a seller. A second user could not use the approval. Removing the file from the company blocked an existing approval. The owner saw unassigned company files and restricted staff did not.
- [ ] Repeat with an eligible and a restricted person through Claude and ChatGPT. Check the approval screen and Activity in both.

**Help impact** [W061 finish](../../../prisma/migrations/20261231105500_help_care_details/migration.sql) is a private proposal. The contact review leaves the reminder plan, deferrals and promised calls unchanged.

### Clearing a reminder

**W050 and W036** Select a pending chase from `get_sale_tasks`. Use its `chaseTaskId` and matching `milestoneCode` on the same sale in `preview_milestone_confirmation` and `confirm_milestone`. Keep `confirmationDate` (the day you confirmed the step, today in the UK by default) separate from a required `eventDate`, such as the booked survey date. Review the named task, due day, changes and potential notifications in TSP. Never retry a rejected reminder as a general confirmation.

- [x] The [database comparison](../../../__tests__/mcp/confirm-mcp.int.test.ts) initially offered approval for a missing task. The new check refuses it. A blocked earlier step leaves the chase pending. An invalid date, future confirmation date, changed task, changed count, omitted task, unapproved attempt or replay cannot complete it.
- [x] For an approved seller step, two pending tasks shared a reminder. Only the chosen one became done. The standard engine cancelled the other one, closed the log and saved the backdated confirmation on the step.
- [x] The [local HTTP run](../../../scripts/mcp-e2e-verify.ts) selected a chase through the task list and confirmed it through the approval page. Another agency could not preview it. The previous test used a key without the approval reference, so its retry could pass with no matching effect. The new check requires rows for this approval, exactly one notification reset and exactly one recovery. Each test recipient kept a single queued email and no duplicate event appeared.
- [x] The lender valuation needed an approved mortgage application and a valid booking date. An altered booking date failed. Confirmation on 15 June 2026 and the appointment on 9 July 2029 were stored separately on the right buyer round. Moving the test file to another buyer after approval prevented execution and a new preview for the old task.
- [ ] Repeat the booking, replacement and access checks in both hosted clients. Exchange, readiness and completion still require dedicated approvals. A reminder without a target step stays in TSP.

**Help impact** [W050 and W036 finish](../../../prisma/migrations/20261231104200_help_reminder_completion/migration.sql) are private proposals for people with access to the file. The same code files contain unrelated task, memorandum and buyer replacement paths. Instructions for those are unchanged.

### Chase timeline

**W053** Use `get_automation_state` with `view: "timeline"`. The original settings view stays the default. Agency directors and negotiators need access to the self-managed sale. TSP internal privileged accounts remain outside this connector. The reader checks the file, current user and buyer round again after loading the same threads as the [file tab](../../../app/agent/transactions/[id]/chase/page.tsx). It omits message bodies, subjects, internal notes, avatars and email links. Use `nextOffset` for later threads.

- [x] The original tool returned settings only. The [signed-in run](../../../scripts/mcp-pilot-verify.ts) with `--chase-timeline` passed 117 checks after implementation. TSP and the assistant agreed on counts, order and next date. The old buyer, an unavailable milestone and an outsourced sale stayed out. An agency director retained access after reassignment. The previous negotiator and another agency could not read the sale.
- [x] A manual chase recorded no send time, recipient or queued email. The assistant labelled the internal record separately from an actual delivery receipt. Plans and recorded activity alone cannot prove delivery.
- [x] **TSP correction approved 31 December.** The original test of a manual record showed “Chase emailed” and “Sent” in the TSP service despite zero recipients, no send time and zero queued messages. The repeat showed “Manual chase recorded”, count one, no delivery badge and no email link. A separate synthetic delivered email retained its receipt and link. The [signed-in run](../../../scripts/mcp-pilot-verify.ts) passed 118 checks. TSP and both assistant integrations now use the same event. This change leaves stored records alone.
- [ ] Verify the rendered history on staging and compare both native clients, including a manual contact and a real test message.
- [x] Local forecast and wording checks are recorded [above](#planned-chase-wording-and-skips).

**Help impact** A [private W053 finish proposal](../../../prisma/migrations/20261231100500_help_mcp_chase_timeline/migration.sql) covers eligibility and delivery evidence. This run did not approve or publish it.

**Follow-up Help impact** [W052 and W053 finish and W051 retry](../../../prisma/migrations/20261231102300_help_manual_chase/migration.sql) distinguish the team record, email evidence and pending reminder count. These are private proposals.

### Delay and wake checks

**W051** Use `manage_chase` with `snooze` for one pending task or `snooze_many` for selected task IDs and one sale. Look up current IDs with `get_sale_tasks`. The response separates successful and skipped selections. One private Activity note records the names, actual date and shared reason. Specifying seven working days no longer selects the five-day Next week shortcut. `extend` changes an active future snooze by log ID and creates no second note.

- [x] Waking removes the snooze and its reason. An active reminder is due at 6 am UK that day. No email goes out and the next engine run handles eligible tasks. An inactive reminder stays inactive.
- [x] The task reader exposes the actual due instant and counts reminders with at least one pending chase, as on the file. The disposable clock test compares the count before snooze, after snooze and after waking.
- [x] A Saturday hold of 7 July 2029 moves to Monday 9 July. The first comparison failed because the SQL test driver interpreted the date stored without a time zone as local midnight, converting it to 23:00 UTC the previous day. Checked the stored value directly, the date read through Prisma and the assistant’s response. All three gave 9 July. No saved dates were changed.
- [x] [Timing](../../../scripts/mcp-timing-verify.ts) failed on the original reply at 05:59:59. The saved time, reply, task list and regeneration now agree one second before, at and after 6 am in summer and winter. A retry makes no new claim about today's schedule.
- [x] [Authenticated pilot](../../../scripts/mcp-pilot-verify.ts) with `--reminder-due` passed 119 checks. Cases include read-only denial, mixed and duplicate IDs, reassignment, a completed reminder, invalid dates, partial success, one note, seven working days, a weekend and Christmas. The original 2031 holiday fixture lay beyond the seeded calendar. The repeat uses 2029 within coverage. The separate timing run also checked 7 and 365 working days and rejected a return date of today. It completed with the database closed after a previous process stayed open after testing.
- [x] The first full Jest run had seven Welcome email failures with no signing key in the isolated checkout, plus one incomplete reminder module mock. The repeat with an ephemeral test key and the real shared extension function passed 2,920 of 2,920. No credentials were committed.
- [ ] Compare actual queue and Activity entries with the replies in both hosted clients. Include a new message arriving during Support review and loss of file access before retrying a snooze.

**Help impact** The [private W051 finish proposal](../../../prisma/migrations/20261231095200_help_mcp_reminder_due/migration.sql) covers the saved date, batch results, team note and wake time. No change to clearing a milestone, chasing a contact, enquiry holds or task assignment.

### Shared Support read receipts

**W108** The team shares a read marker. TSP now uses the last visible message's saved time and ID for both the customer and staff views. Internal notes stay private. An older open window cannot move the marker backwards. In a connected assistant, review the conversation and approve marking it read in TSP. A newer reply requires a fresh review and approval.

Four [regression cases](../../../__tests__/mcp/support-m1.int.test.ts) failed before the change. All 24 cases passed afterwards. All 24 timing samples matched the saved message and had zero unread replies after a read. The [signed-in pilot](../../../scripts/mcp-pilot-verify.ts) refused a changed conversation after approval without clearing the new reply. Check both hosted clients and two concurrent signed-in users on staging.

**Help impact** A [private W108 finish proposal](../../../prisma/migrations/20261231094000_help_support_read/migration.sql) explains what remains unread. No guidance was published. Attachments still need TSP.

### Agency requests

Incoming progression requests appear on the Hub. With Business administration an agency director can list current incoming requests and prepare a response. Check the agency, business, date, fee terms and effect before confirming. An acceptance can restore an archived relationship. The [same service](../../../lib/services/progression-clients.ts) saves the approval result and client relationship together. It leaves the sales on their original assignments. Declining dismisses that request.

With Support selected, an agency director or negotiator can list the CRM catalogue and their agency’s interest. Confirm the product, agency and requester in TSP. The [request](../../../lib/services/mcp-agency-requests.ts) records interest in Command. It does not connect, transfer sales or open a support conversation. Support also includes the organisation’s shared conversations. Reconnect to grant the new access.

The local director and negotiator registered a listed CRM and a named alternative, checked agency privacy and confirmed the original requester and date survived duplicate proposals. A different product and another connection could not use the approval. Director checks covered expired, withdrawn, outgoing and other-agency requests. A changed rate invalidated both a pending and an approved response. Declining kept the businesses separate. Accepting recorded the terms without assigning sales. Fresh approval reinstated the same archived relationship. The progression feature switch and a non-director both prevented access.

Chromium checked the options with the keyboard and captured the [360 × 780 phone view](evidence/agency-requests/light.png) and [1280 × 960 desktop view](evidence/agency-requests/dark.png). Both fit horizontally and the phone page scrolls vertically. The [Canonical specimen](evidence/agency-requests/canonical.png) had all choices clear. A local director approved one Reapit request in TSP. No external CRM was connected. Physical devices, screen readers and hosted assistants are untested.

**Help impact** covers W081 start, W086 finish and W114 finish. The [private proposals](../../../prisma/migrations/20261230220500_help_mcp_agency_requests/migration.sql) require owner review.

### Bell checks

The [bell](../../../components/layout/AgentBell.tsx) and assistant use the [same rows](../../../lib/services/agent-bell.ts). The feed merges up to 150 milestone records with 50 recent notices and checks live task visibility, duplicate task alerts and the current buyer. Opening the bell in TSP changes the saved read time. Chat leaves it alone, even on the first read. The default menu shows 12. The count also includes qualifying older rows in the same window. A person’s own staff confirmations remain in the list without adding to the badge. Future visit dates use the recording time.

The [connector](../../../lib/services/mcp-bell.ts) intersects current app visibility with TSP’s stricter file checks. Only the caller’s permitted notifications are read under the restricted database role. File access is checked again before returning the list or counts. It does not send the raw payload, avatars or storage references.

Run `node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/mcp-pilot-verify.ts --bell` on the disposable fixture. The 129 passing checks include the original bell and Updates comparisons and seven more covering history, assignment, limits and wider visibility. The agency user saw the current buyer’s solicitor confirmation and the colleague’s update. Personal confirmations, an archived buyer, a retired step, a booking dated tomorrow and a notification for someone else did not inflate the count. The latest task nudge replaced the assignment and disappeared after completion. The menu showed 12 of 17 items with 15 unread. Two reads preserved the saved time. Losing file access removed all 17 from the original connection.

The [Chromium check](../../../e2e/mcp-auth-roundtrip.spec.ts) signed in as a synthetic agency director. A sales read connection listed the solicitor notice first. The actual TSP menu returned the same sentences in the same order. The badge showed one before and after another assistant read. Opening the bell in the browser cleared the badge to zero on the same connection and kept the notice in history.

**Help impact** covers the W013 answer. The [private proposal](../../../prisma/migrations/20261230222500_help_mcp_bell/migration.sql) requires owner review.

### Existing sale import

An agency on the [TSP migration list](../../../lib/agency-features/migrate-sale.ts) can read the applicable historical steps for the agreed tenure and funding. A director or negotiator with sales write access can review one self-managed sale they will manage, up to four buyers and sellers on each side and verified dates. [Review](../../../lib/services/mcp-sale-import.ts) checks each named step against the grid, paired events and the current prerequisites. The [shared migration](../../../lib/services/sale-migration.ts) keeps the start date, pauses client email and creates no invitations. It consumes approval in the same transaction as the initial file. Setup and historical dates follow that transaction. If they are interrupted, check the file in TSP before any further action.

Run `node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/mcp-pilot-verify.ts --sale-import` on the disposable fixture. All 131 local checks passed, including 23 specific to migration. These overlap with the other pilot modes. The test refused the disabled agency, a missing prerequisite, future dates, duplicate contacts, unusable steps, unsupported fields, changed terms, changed grants and a removed user's pending review. Two simultaneous calls created one sale. The active buyer, historical dates and agent were correct on the file. PM7 also recorded VM7. The email queue stayed the same.

The first failure simulation tried to install a test constraint through the application role. PostgreSQL refused. The isolated fixture now installs that temporary constraint itself. A contact failure after creation reported an incomplete file with paused email. The same approval could not create another. The regular TSP service still recognised a finished import and rejected a different key for the same address.

Chromium used `MCP_CHECK_IMPORT=1` in the [isolated harness](../../../scripts/mcp-inapp-serve.ts) to enable the synthetic agency only. The sales catalogues contained 42 and 124 tools. The optional runs contained 44 and 136. The review displayed the address, people, date and email hold. After approval the connector retrieved both saved contacts. Replay was refused. The browser passed in 1.6 minutes. An orphaned test database worker was closed after verifying its parent, start time and test log.

The first acceptance run correctly skipped an older draft version. The proposal now builds on W020 version 2 and preserves its signed-in start instructions.

Use TSP for a duplicate, another managing agent or progressor, attached memorandum, chain, fees and professional contacts at import. The [W020 finish proposal](../../../prisma/migrations/20261230223500_help_mcp_sale_import/migration.sql) is private and requires owner review. The existing authorisation list remains unchanged.

### Client invoice ledger

Owners of enabled progression businesses can reconnect with Business administration and ask for the invoices section of `get_business_settings`. The [owner read](../../../lib/services/mcp-client-invoices.ts) uses the [same invoice list](../../../lib/progression/client-invoice-list.ts) as Settings. It includes sent, overdue, paid and void invoices. Dates shown are issue and due dates. Check the schedule and billing point separately from which invoices were actually issued. Monetary amounts are in pence. Only the owner’s business can access its history, including previous clients.

The read includes no PDF, bank details, card data, payment timestamps, recipient addresses, snapshots or invoice design. No payment or refund, client email, change of status or schedule change happens here.

The local pilot compared sent, overdue, paid and void invoices with TSP’s ledger. One owner’s 27 invoices appeared over two pages. Another business serving the same agency stayed out of the list and totals. A director, a staff member, an older grant, a client override and a disabled feature could not retrieve the ledger.

Signed-in Chromium covered [phone consent](evidence/invoice-ledger/light.png), [desktop consent](evidence/invoice-ledger/dark.png) and the [Canonical specimen](evidence/invoice-ledger/canonical.png). The first browser and database checks expected earlier consent wording. Both passed with the full invoice disclosure required. The owner ledger check used the authenticated local MCP. Live providers and both hosted clients remain open.

**Help impact** covers W099 start and W114 finish. The [private proposals](../../../prisma/migrations/20261230224000_help_mcp_invoice_ledger/migration.sql) require owner review.

### Payment records and completion reminders

The [completion reminder](../../../lib/progression/client-invoice-cron.ts) lists tomorrow’s sales without promising which billing month applies. Its [local checks](../../../__tests__/progression/client-invoice-cron.test.ts) include a January completion already billed in December, grouping by agency, a missing director and opt-out. Delivery is simulated.

In TSP a void invoice still offers its PDF. The [payment record](../../../lib/progression/client-invoice-status.ts) can change only from sent to paid or from paid back to sent. Overdue is still derived from the due date. In a connected assistant, an owner with Business administration and permission to make changes can request invoicePayment. Review the client, invoice number, period, amount and effect in TSP every time. No transfer, refund or email occurs. A stale proposal cannot apply to a newly void or changed invoice.

The [W099 finish proposal](../../../prisma/migrations/20261230232500_help_mcp_invoice_payment_record/migration.sql) remains private. W114 already requires separate approval for every optional change. No new role, scope or field access.

**Local verification.** The pilot checked original and corrected totals against TSP, duplicate attempts, substituted invoices, a second grant and a different business serving the same agency. Staff, agency directors, read-only grants and a disabled feature could not approve a payment. Voiding an invoice between preview and execution invalidated pending and approved changes. A replacement payment also invalidated an earlier undo. The original void row never changed. The malformed business reference test initially expected a normal reply. It now checks the actual input rejection before any approval is minted.

The [owner screen](../../../components/progression/BusinessInvoicesLedger.tsx) uses the shared RowActionsMenu. The [Canonical fixture](../../../app/dev/canonical/BusinessInvoicesSpecimen.tsx) uses this same ledger with separate simulated actions. The first catalogue test found an indirect fixture reference. It now points to the renderer and all seven targeted checks pass.

**Signed-in owner review.** Two local Chromium tests passed. The [phone](evidence/invoice-status/phone.png) at 390 × 900 and [desktop](evidence/invoice-status/desktop.png) at 1280 × 900 show the full void menu with Download PDF as the only action. The [Canonical example](evidence/invoice-status/canonical.png) at `client-invoices-ledger` uses `shared-row-actions-menu` and `shared-popover`. In both the application and the specimen a paid invoice can be corrected. The [dark approval](evidence/invoice-status/review.png) shows the client, invoice, period, amount and effect. A second approval was required to reverse the record. Neither link worked twice. The test waits for the menu to be in view before recording evidence. External Stripe loading was blocked locally. No real payment or PDF download was tested. Dark ledger, assistive technology, physical device, dependency review, visual sign-off and both hosted clients remain open.

### Draft memorandum

With New sale enabled, attach the memorandum in TSP. Reconnect with Personal settings and drafts and permission to make changes. Choose your own current draft. The [draft summary](../../../lib/services/mcp-sale-drafts.ts) can indicate whether it has a memorandum. It excludes the document, storage address and editor data. In the [signed-in review](../../../lib/services/mcp-draft-memo.ts), check the destination, agency, property, document name, format, size and revision. The provider may retain a copy. The [tools](../../../lib/mcp/draft-memo-tools-canonical.ts) support a PDF, JPEG, PNG or WebP up to 3 MB. Each transfer needs a fresh approval. Review each suggested edit separately.

Keep uploading, other attachments, older drafts, relisting, automatic extraction and final submission in TSP. Check whether the client can actually display the document before relying on its contents.

The [pilot](../../../scripts/mcp-pilot-verify.ts) used simulated storage and a synthetic draft. A second author, a read-only connection, an older grant and a stale revision were refused. The signed-in review identified the exact document and destination. Two simultaneous requests resulted in one transfer. A changed object, a disabled journey and promotion during download blocked release. Mismatched types, foreign paths and files above the limit were refused before a storage request. The test checked these conditions with a synthetic PDF. Real storage and client rendering are open.

Signed-in Chromium exercised the revised [phone consent](evidence/draft-memo/light.png), [desktop consent](evidence/draft-memo/dark.png) and [Canonical example](evidence/draft-memo/canonical.png). It also reopened the approved draft in TSP. File transfer itself used the separate pilot.

**Help impact** covers W019 answer and W114 finish. Both [proposals](../../../prisma/migrations/20261230230500_help_mcp_draft_memo/migration.sql) stay private for owner review.

### Personal to-dos

Choose Personal settings and drafts when reconnecting. Ask for the personalTasks section of get_personal_settings. List your own unlinked tasks or search by title. Select one item to see its notes and progress. The [personal task service](../../../lib/services/mcp-personal-tasks.ts) excludes file tasks, requests, other authors, reviews and possible promises. It follows TSP’s [manual task creation](../../../lib/services/manual-tasks.ts) and [change rules](../../../lib/services/task-change.ts). A progression business owner cannot read a colleague’s unlinked tasks.

With permission to make changes, use the personalTask option and check the proposal in TSP. A date is optional. New dates must be today or later in the UK. Each creation, edit, completion and reopening needs its own approval. Clear a day to put a task back in Inbox. Removal and undo of an overdue date stay in TSP. This branch leaves file task permissions and database grants unchanged.

**Help impact** covers W062 finish, W064 retry, W065 finish and W114 finish. The [proposals](../../../prisma/migrations/20261230235000_help_mcp_personal_tasks/migration.sql) are private.

**Local checks.** The [authenticated pilot](../../../scripts/mcp-pilot-verify.ts) refused a connection predating the disclosure, a different author, a delegated item, a request, a possible promise, a review and a task in another agency. It rejected a past day and an invalid date. A competing edit, altered wording, a replay and linking the task to a file each invalidated the old proposal. An approved completion and a separate reopening set and cleared the completion date. A progression owner could not retrieve a member’s item. The first local run found a character the temporary Windows database could not store in a review. The review now names current and new values on separate lines. All 424 checks passed after that fix.

**Browser review.** Sign-in and the first two local browser checks passed, including the owner invoice workflow. On review the read-only option repeated an instruction about approving changes. The second run checked [read-only access on a phone](evidence/personal-tasks/light.png) and [access to make changes on desktop](evidence/personal-tasks/dark.png) after removing the extra sentence. All three boxes began clear, keyboard selection worked, and the approval instruction appeared only for write access. The same consent form in Canonical remained inert. TSP showed the [first approval](evidence/personal-tasks/review.png) and the new task appeared under Today. The [second approval](evidence/personal-tasks/edit.png) showed both titles and both date choices. Reading the saved task confirmed the new title, no date and unchanged notes. The second run targeted the connection workflow only. Visual approval, physical devices, assistive technology, both hosted clients and staging remain open.

### Planned completion dates

Check get_handover with the completion_date section for the current buyer round. Request plan_completion with an explicit day or null to remove a date. TSP shows the property, old and new dates and any reason for its history. The earliest date is the exchange day recorded on the file. TSP validates against the stored exchange stamp, which can differ from the event day when exchange was entered late. The review labels the stamp as recorded. If a legacy sale lacks a stamp the assistant asks the user to check TSP because it cannot establish the earliest valid date. No historic dates or application checks have been changed. [The same rule](../../../lib/services/planned-completion.ts) and history text apply on the [file](../../../app/actions/transactions.ts) and in the [assistant](../../../lib/mcp/handover-tools-canonical.ts). The change needs separate approval. It leaves the sale open, the milestones unchanged and key collection alone. Use the separate confirmation for actual completion.

**Help impact** covers W041 finish. The [proposal](../../../prisma/migrations/20261231010500_help_mcp_planned_completion/migration.sql) is private.

**Local review.** The [sale outcomes comparison](#sale-outcome-checks) rejected a sale belonging to another agency, a missing exchange, a missing date stamp, an earlier day, an unchanged plan and mixed key requests. It checked that the review named the sale, both dates and the reason. A conflicting date or actual completion stopped the previous approval. Changing the day, reason or connection also failed. A valid edit wrote one audit event. Removing the date and planning for the recorded exchange day both worked. Confirming actual completion still required its own review. Check both native clients and the rendered diary on staging.

### Updates across files

For recent sale activity use get_recent_updates with source fileActivity. The default remains product news. Use get_notifications for the bell. [The assistant](../../../lib/services/mcp-file-updates.ts) uses [TSP’s Updates feed](../../../lib/services/agent.ts) with the additional file restrictions, including a check after loading. It filters the recent feed by file, address, UK day, type, who, side or display stage. As on the [Updates screen](../../../components/comms/CommsActivityFeed.tsx), the side filter keeps unsided entries and the stage filter only narrows milestones. Select the milestone type too for steps alone. Prices are in pence. This view has per-type limits and a combined maximum of 150 entries. For more context check the file itself. In chat no read clears the bell. Document metadata omits storage details and contents.

**Help impact** covers W066 finish. The [proposal](../../../prisma/migrations/20261231014000_help_mcp_file_updates/migration.sql) is private.

**Local comparison.** The authenticated [pilot](../../../scripts/mcp-pilot-verify.ts) matched the order and times in TSP’s feed across two pages. It covered steps, prices, shared notes, replies from solicitors, document names and alerts. It checked UK midnight in summer, address search, multiple types, the Who filter, side and stage. No earlier buyer document, private note, file location or hidden notice payload appeared. Both chat reads left the bell untouched. [All eight access cases](#file-access-release-check) matched the file page across ten surfaces.

**File alert privacy approved on 31 December.** A negotiator who could no longer open a test sale used to receive 13 linked alerts in TSP’s [bell](../../../lib/services/agent-bell.ts) and [Updates](../../../lib/services/agent.ts), including the address. The MCP already hid them. The app now checks the recipient and [current file visibility](../../../lib/services/agent.ts) before retrieving addresses, applying the 50-notice limit, filling the 12-item menu or counting unread alerts. Both Updates layouts apply the same rule. The assistant also checks its current file boundary. Personal task notices keep their existing ownership checks. No saved history was removed.

On the [isolated pilot](../../../scripts/mcp-pilot-verify.ts) the 13 old alerts disappeared from both TSP services after reassignment, all 13 remained in the database, and a new assignment restored all 13. Removing the assignment hid them again. Adding 61 newer hidden alerts left an older permitted notice and personal nudge visible in the bell. Updates showed just the permitted file. Granting and removing wider access changed both results. No real accounts or client messages were used. [Private Help](../../../prisma/migrations/20261231050000_help_current_file_alerts/migration.sql) covers W013 answer and W066 finish.

### Auto emails history and problems

Ask for History over the last 30 days or Problems in the last 7, 30 or 90 days. The [assistant](../../../lib/mcp/pending-mail-tools-canonical.ts) applies the existing Auto emails permissions and current buyer checks before using the [same list rules](../../../lib/services/automated-emails-list.ts) as TSP. Search by property, recipient or subject. Filter by category, role or delivery outcome. Multiple milestones can share one digest. A recorded send alone cannot confirm delivery. Filter further if there are more than 2,000 results.

Ask about an individual file without a view to check client emails withheld because of a pause or opt-out. The two additional views show solicitor chases and client email results without bodies, photos, subject lines, tracking links or raw provider errors. Forecasts and export remain in TSP. Neither view initiates a send or retry.

Five new checks in the [authenticated pilot](../../../scripts/mcp-pilot-verify.ts) compare results with the TSP service and cover grouping, withholding, previous buyers, dates, search and pagination. The eight file scenarios also test both the whole list and an individual sale. A negotiator sees the email only when they own or progress the sale. Wider file access, including access at the same firm, did not broaden Auto emails.

**Help impact** covers W068 finish and W070 retry. The [proposals](../../../prisma/migrations/20261231023000_help_mcp_mail_history/migration.sql) are private.

### Enquiries queue

Use [get_enquiries](../../../lib/mcp/repo/canonical-attention.ts) with `view: queue` for the Enquiries page. The existing portfolio summary and per-sale tracker remain available. [The queue](../../../lib/services/mcp-enquiry-queue.ts) uses the [TSP service](../../../lib/services/enquiries.ts) with current file access, self-managed history where needed, Just mine and business assignments. An unavailable queue, a failed read, no open loops and no search results are separate outcomes.

Ask for the side, attention group or quietest files. Check the latest movement, partial replies, expected date, personal reminder and any pack hold before chasing. Search by property, current buyer or seller, solicitor, handler or solicitor email. The summary omits email addresses, notes, photos and contact lists. Searching and reading do not chase anyone.

Run the [disposable pilot](../../../scripts/mcp-pilot-verify.ts) with `--enquiry-queue`. All 127 checks including the setup passed locally. The queue matched TSP for every eligible file’s attention group, side and quiet days. Test cases cover a new negotiator, assignment, removal, current and former buyer searches, director view change, drafts, closed loops, outsider refusal and owner versus progressor visibility. Repeat on staging with the native interfaces.

**Help impact** covers W054 finish. The [queue proposal](../../../prisma/migrations/20261231031000_help_mcp_enquiry_queue/migration.sql) stays private.

### Enquiry notes, dates and history

The [enquiry review](../../../lib/mcp/repo/enquiry-changes.ts) supports four changes through `manage_enquiry`. Review the exact proposal, confirm it in TSP and submit the same details and approval reference once. No email is sent. These actions require an accessible active sale.

- Use `set_outstanding` to replace or clear the internal note without confirming a step or restarting the clock.
- Use `snooze_replies` for a dated personal reminder and optional reason. The review shows the date that will be replaced, including an agreed date. Use `wake_replies` to bring back a personal delay only. A management pack hold remains separate.
- Use `snooze_raise` before enquiries have been raised. It sets the current buyer's available PM14 reminder to 6 am on a working day. Review the actual day and any activity note. The milestone stays open.
- Use `get_enquiries` with a sale reference to check current movements and chases. A failed, bounced, cancelled, held or uncertain attempt cannot establish a send. Confirm receipt separately. Older buyer activity stays out of the current history.

Run the [pilot](../../../scripts/mcp-pilot-verify.ts) with `--enquiry-actions`. All 139 checks including shared setup passed locally. The run checked held, failed, sent, bounced and cancelled chases. It also checked previous rounds by date and ID, reviews, later edits, replay, changed connection, weekend dates, closed steps, transfer and replacement without issuing any email or changing any real file.

**Help impact** covers W055 retry and W056 retry. The [proposals](../../../prisma/migrations/20261231034000_help_mcp_enquiry_actions/migration.sql) stay private.

### Completion diary and performance

Use [get_reporting](../../../lib/mcp/repo/canonical-business.ts) for three [Completions views](../../../lib/services/mcp-completions.ts). The usual report without a view stays available.

- `completionDiary` lists exchanged sales still awaiting completion. Search the address and filter by inclusive UK dates or urgency. TSP groups the next seven and following seven days separately. Undated sales have their own group. Check missing values before quoting the viewer’s fee total.
- `completedSales` lists completed records in the current view. Date and address filters narrow the result. A date filter leaves out undated records.
- `completionPerformance` uses TSP’s fixed 30-day count and value. Check the 180-day sample for average time from exchange and the percentage completed by target. Missing data and no eligible targets do not imply zero performance.

The [isolated pilot](../../../scripts/mcp-pilot-verify.ts) with `--completion-diary` passed 122 checks including the shared setup. Tests cover both UK clock-change days, missing price or target, actual versus planned, role-specific fees, unassignment, a second agency, page order, the director’s selected view and agreement with the underlying service. Repeat with the deployed screens and hosted clients.

**Fee comparison on the privacy branch.** With a single assigned sale and an external progression company member, the general [weekly report](../../../lib/mcp/repo/canonical-business.ts) showed £511.15. That is the estate agent’s recorded fee, which also came through the [TSP data source](../../../lib/services/agent.ts) used by [Analytics](../../../app/agent/analytics/page.tsx). On that sale the progression company’s Completions view showed its own £123.45 rate. These are different figures for different work. Never tell the progressor that the agency total is their income.

To repeat the comparison, use the synthetic worker in `--completion-diary` before removing their assignment. Compare `get_reporting` without filters, `getAgentTransactions` for the worker and the first `viewerFeePence` in `completionDiary`. A one-off local check returned `tspAnalyticsSource=51115, mcpLiveCount=1, mcpLiveTotal=51115, tspBusinessRate=12345, mcpCompletions=12345`. This checked the service inputs and tool results. Review the rendered fee labels and intended audience on the integrated build. No fee rule, access or amount was changed.

**Help impact** covers W043 finish. The [proposal](../../../prisma/migrations/20261231040000_help_mcp_completions/migration.sql) remains private.

### Finding sales across pages

The [file list and address search](../../../lib/mcp/repo/sale-reader.ts) accept status and `mineOnly` filters. Ask for the next page with the same search and filters. Each request checks current file access again. Keep the first page’s filters when continuing. Start again if files have changed while paging. The order is creation time for the list and latest edit for a search. A unique sale reference separates equal timestamps. A continuation never grants access.

The [authenticated pilot](../../../scripts/mcp-pilot-verify.ts) with `--sale-search` passed 118 checks including the shared setup. A batch of 217 records with identical timestamps appeared once each across the 200-item list and 100-item address search limits. Checked all four statuses, postcode, director and negotiator scope, hidden draft, another agency, old timestamp input, page-token misuse and a removed assignment between pages. The separate access exercise covers other firm and wider cases.

**Help impact** covers files.find filter. The [private draft](../../../prisma/migrations/20261231043000_help_mcp_sale_search/migration.sql) needs owner review.

### Page shortcuts and Reminders

Ask for a page by name with [search_help](../../../lib/mcp/guidance-tools-canonical.ts) and `source: pages`. With no query it returns the [same seven shortcuts](../../../lib/agent/search-shortcuts.ts) as TSP Search before typing. It accepts short names and the director’s All Files label. Use [sale search](#finding-sales-across-pages) for properties. Guide search remains limited to published evidence for the signed-in reader.

The [entry checks](../../../lib/services/mcp-page-shortcuts.ts) distinguish the page from the work on it. A real in-house sale, including one completed or withdrawn, qualifies the agency director. A negotiator must have agreed it or be assigned to it. Demos, drafts and outsourced sales do not unlock the queue. For an outsourced sale, look on the file. The agency restriction does not apply to progression businesses. A business with no clients reaches Clients for an owner or the Hub for a colleague when trying New sale. TSP checks all access again. These shortcuts neither create a sale nor count reminders.

All 141 checks in the [authenticated queue run](../../../scripts/mcp-pilot-verify.ts) with `--enquiry-queue` passed locally. This includes 14 new shortcut checks across directors, negotiators, business owners and progressors. Tested a withdrawn assignment, a client connection and removal, pagination, mixed file and page inputs, unknown URLs and a colleague’s sale. The [private Help proposal](../../../prisma/migrations/20261231044500_help_mcp_page_shortcuts/migration.sql) covers W009 and W049 start. No guides were released.

## File access release check

**Stricter file access approved 30 December.** The first local retest passed all eight comparisons. From the review checkout with a generated Prisma client run the following isolated check in addition to the normal pilot.

```
node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/mcp-pilot-verify.ts --file-access
```

The [pilot](../../../scripts/mcp-pilot-verify.ts) uses one synthetic negotiator and a disposable database. It compares the [file guard](../../../lib/security/agent-file-access.ts) and [live-file draft rule](../../../lib/services/file-page-context.ts) to the authenticated MCP. A difference exits with failure. It checks proposal availability without fetching any file. The initial result against `9927db39` was reproduced against the 114-tool implementation at `9a80a59c` after the metadata guard update.

The 31 December privacy rerun checked the TSP bell and Updates in all eight scenarios alongside the ten MCP checks. On the first pass the MCP refused the same-firm query with `permission denied for table User`. Its restricted role cannot look up staff by firm. The corrected query uses permitted owner IDs, retains both file boundaries and grants no extra database access. All eight cases then passed. A director’s two additional checks agreed across TSP and the MCP for same and different firms.

```text
PASS All 13 old file alerts stay stored but disappear from TSP bell and Updates after reassignment
PASS A fresh assignment restores all 13 historical notices in both TSP surfaces
PASS 61 newer hidden notices cannot displace a visible file notice or personal task in either bell
PASS A director with a firm filter sees no alert from another firm
PASS A director sees their firm's alerts in TSP and in chat
FILE ACCESS CHECKS PASSED
```

| Scenario | TSP file | MCP list, search, overview, document names, correspondence, chat list, messages, notifications and Updates | MCP document review |
| --- | --- | --- | --- |
| Ordinary colleague | Denied | Denied | Denied |
| File owner | Allowed | Returned | Allowed |
| Assigned | Allowed | Returned | Allowed |
| Assignment removed | Denied | Denied | Denied |
| Agency-wide access | Allowed | Returned | Allowed |
| Wider access within the same firm | Allowed | Returned | Allowed |
| Wider access outside the firm | Denied | Denied | Denied |
| Another person's draft | Denied | Denied | Denied |

One raw result from that run was `FILE ACCESS assignment removed deny {"list":true,"search":true,"overview":true,"documents":true,"documentReview":false}`. The app's authorisation helper checks ownership, assignment and the director-granted ceiling. The old MCP agency scope could include other files. The table now shows the rerun with the restricted database role and current user scope. It is a synthetic finding. No inference about access to live records has been made.

- [x] Ellis approved the stricter live file boundary across the MCP. An external progressor’s assignment alone cannot override a different business.
- [x] Compared list, search, detail, document names, document review, correspondence, and notifications on the same connection across all eight rows. No document downloaded.
- [x] Checked an assigned write, removal, a refused write with no new row, an unavailable review link, pending and status checks, separate grant, an approved document, and a file leaving the external business.
- [x] After unassignment the original pilot called all 39 then-registered sales reads on the same token. Checked responses for the synthetic property address, buyer contact and email, document reference, inbound reference and content, and linked notification. Removed an echo of the supplied correspondence reference from the denial. These checks cannot establish absence of every indirect disclosure.
- [ ] Confirm counts, shared chains, nested records, history, handoffs, role changes and all direct and indirect reads with real client sessions.
- [x] Ellis approved buyer replacement with separate approval each time.
- [x] Disposable pilot verified an outstanding message blocks replacement, a failed round creation rolls back approval and archive, two simultaneous attempts commit once and a previous buyer is unavailable for a new email.
- [ ] Verify real client rendering, prior-round history, held introductions, chain variants, professional directory choices and outsourced cases before release.

## Handover for the next chat

**1 January 2027. Aim for founder testing before 4 January 2027.** Continue from the cumulative `mcp/jan04-agency-introductions` feature branch or its verified successor in the dedicated worktree. Check the branch, status, upstream and ongoing edits first. The primary staging checkout has separate work. Keep it intact. Read AGENTS.md, CLAUDE.md, docs/PRODUCT_TRUTH.md, the [previous pilot](61-january-pilot.md) and this live checklist. Use the [branch order](#review-branches-in-order) for independent review. Staging and production have not been authorised for deployment in this run.

### Decisions already given

Ellis has already answered these questions. Keep the decisions below. Repeated question cards are stale. Do not reopen an answered decision just because an old card is still visible.

- The founder confirmed that the WhatsApp integration was retired. Do not bring back chat access, pairing, imports, sends or automatic tasks. See [the release hold](#retired-integration).
- Apply TSP’s stricter file access everywhere. Require separate signed-in approval for every document transfer and every buyer replacement. Keep credentials, codes and payment details in TSP.
- Keep Personal settings and drafts, Business administration and Support as separate opt-ins. Require fresh approval for sensitive changes. Never grant new access silently to an existing connection.
- Preserve phone choices when saving email settings. Do not turn on the morning digest. Suppressed email must not appear as sent.
- Follow TSP’s bell and current file access. Asking in chat leaves alerts unread.
- Agency directors and negotiators may register CRM interest with Support. Approve each request in TSP. This does not connect a CRM or send sales.
- Agency directors with Business administration may accept or decline a named progression company from the Hub. Require approval for each response. No sales are assigned automatically. Correct the W081 private draft.
- With Personal settings, show the user their own sending status. Verify in Account → Connections → Sending addresses. Correct the W087 private draft. The earlier question about this was already answered with option 1.
- **W025 and W074 implemented on the review branch in both TSP and the MCP.** For new solicitor and broker selections on real sales, hide demo people and firms. Show the firm and person by name before approval. Confirm that the person still works at that firm at the moment of saving. Leave all existing records untouched for review.

- **W099 completion reminder implemented for review.** Remove only the promise that tomorrow’s completions will be on this month’s invoice. Keep the list of sales, recipients, timing and billing rules unchanged.
- **W099 void invoice protection implemented for review in TSP and the MCP.** Keep void invoices visible for history. Reject changes to their payment status in both the interface and server. Owners may mark outstanding invoices as paid or reverse an incorrectly recorded payment. Require fresh signed-in approval per change through the MCP. Recording a status must never move money.

### Where to continue

The [directory comparison](#sale-outcome-checks) passes on synthetic records. Keep existing records unchanged.

All seven questions in the last decision round have answers and implementations on the review branches. See [payment records and completion reminders](#payment-records-and-completion-reminders) and [outstanding checks](#open-decisions-and-remaining-work).

The additional privacy decision is also settled. Keep alerts visible only for currently visible files in both TSP screens. Keep personal reminders and the underlying history. See [Updates across files](#updates-across-files).

On 31 December the founder approved correcting Support read receipts and the time reported when waking a chase. Keep the 6 am UK schedule. Both changes have local evidence. Run the shared conversation and timing checks against the integrated build.

The founder approved the wording for manual chases. A call recorded with “I chased them” is a manual chase with no email badge. For a [cash buyer changing to mortgage](#mortgage-steps), restore all three steps together or record the existing offer without notifying the client. For [booking updates](#direct-bookings), check only the current buyer’s offer and firm and exclude previous buyers before preparing emails and phone alerts.

Do not repeat answered questions. If a genuinely new decision is needed, explain a typical example, recommend an option, explain the consequence in plain English and ask once. Keep working on independent items.

Check [personal to-dos](#personal-to-dos) with separate owner and member accounts on both hosted clients. Keep removal and the [existing restrictions](49-phase2-closure.md) in TSP.

Continue through the partial guides and unmapped [actions and API methods](#implementation-review). Keep the local, hosted Claude and ChatGPT columns separate. Re-run the combined tests on the reviewed candidate and record actual outcomes. No live client messages, payments, published guidance or deployments. Independent branch review and separate founder release approval remain outstanding.

## Open decisions and remaining work

- [x] **Connection permissions agreed.** Separate opt-ins for personal settings, business administration and support. Reconnect to add access, require fresh approval for sensitive changes and keep credentials, payment details and provider sign-in in TSP. Local checks passed for the scenarios above. Both hosted client checks remain open.
- [x] **Independent notifications approved.** Keep phone alert choices when saving email settings. Use the same rule in TSP and each connected assistant. A local in-memory test of the actual TSP actions turned off only the client confirmation email. The confirmation phone alert also changed from on to off and the file assignment phone alert from off to on. The morning digest remained off. The [browser regression check](#independent-email-and-phone-choices) now passes locally.
- [x] **Delivery correction approved.** Distinguish withheld messages from sends. Preserve queue retirement and recipient preferences. Verify paused and opted-out records against actual sent totals, history and the MCP. See [failed email retry](#failed-client-email-retry). Immediate send is a separate operation.
- [x] **Support and reminder timing approved and checked locally.** Keep later replies unread. [Waking a chase](#delay-and-wake-checks) retains TSP's 6 am UK schedule.
- [x] **Bell decision approved.** Use TSP’s bell with current file access. Reading in chat leaves the bell untouched. See [local checks](#bell-checks).
- [x] **TSP alert privacy approved and checked locally.** Preserve linked history after access changes. Filter before the menu and count limits. Keep personal alerts. Recheck both TSP layouts on staging.
- [x] **CRM decision approved.** Use Support for agency directors and negotiators. One signed-in approval per request. Recording interest does not start an integration. See [agency requests](#agency-requests) for local results.
- [x] **Director response approved.** Use the Hub in the W081 draft. Allow directors with Business administration to review the named company and confirm each decision separately in TSP. Access stays per assigned file. See [agency requests](#agency-requests) for local results.
- [x] **Sending status approved.** Check individual status with Personal settings. Complete setup on Connections. The W087 correction is private pending owner review.
- [x] **Directory decision approved.** Correct future solicitor and broker selections in both TSP and the MCP. No changes to existing records.
- [x] **Directory fix and local retest.** See the [new selection checks](#sale-outcome-checks). Check form and hosted client behaviour separately.
- [x] **Completion reminder decision approved.** Keep the reminder. Remove only the statement about this month’s invoice.
- [x] **Updated and tested the reminder.** Both message formats, grouped recipients, day boundary, missing recipient and opt-out checked with simulated delivery.
- [x] **Void invoice protection approved.** Keep cancelled invoices visible and prevent their payment status changing in TSP, Claude and ChatGPT.
- [x] **Protected void invoices locally.** See [ledger checks](#payment-records-and-completion-reminders). Verify both hosted clients separately.
- [ ] **Other sales work.** Legacy drafts, live submission of saved drafts, memorandum intake, further historic sale migration variants, follow-up changes after relisting and every partial variant below still need implementation or testing. Do not count a browser link or a similar read as the completed operation.
- [ ] **Integration.** The remote staging branch at `522da54c` on 1 January contains 21 commits outside this branch. The latest changes appointment rescheduling and sale history. A merge simulation against `d5294a4e` found conflicts in 12 paths. No integration or deployment was performed. Recheck both trees before integration. Reconcile the Canonical catalogue, discovery, guide registry, Help decisions and overlapping sale and introduction actions. Re-run gates and permission tests after independent review. Keep separate staging work intact.
- [ ] **Additional appointment scope on staging.** The branch inventory above excludes five newly registered guides. Audit `appointments.availability` (host hours, preview and limits), `appointments.policy` (director or owner settings), `appointments.direct` (sale and diary booking, changes, reminders and outcomes), `appointments.connections` (calendars, video and consent in TSP) and `appointments.invitations` (invites, follow-up and client-only controls). Review the 13 professional exports in appointments and appointment-settings, the separate client action, private booking link redirects, initial page sync, refreshed introduction buyer selection and two protected service routes. Staging’s W112 to W114 numbering overlaps existing guides on this branch. Use stable IDs and reconcile the labels before verification.

A read-only comparison on 31 December with common base `25cea00e` found 12 tracked paths edited on both sides. Seven touch the same base lines in the two working copies. Review transaction actions and the intro call drawer, the Canonical ledger and discovery, plus the three Help files for evidence decisions, reviewed paths and workflows. Also review the Canonical test and page, sale intake creation and settings and transaction services. This is a comparison of changed lines. A clean merge is unverified. No edits were made in the primary checkout.

## Guide checklist

Record a test reference in the relevant column only after checking the business result and denials. A dash means unverified. Local means a workflow-level check. Passing discovery or one example call does not complete a workflow. For device steps check the handoff and return to the assistant.

| Guide | Professional goal | State | Related MCP operations | Outstanding work or case to verify | Local | Claude | ChatGPT |
| --- | --- | --- | --- | --- | --- | --- | --- |
| help.w001 | Choose the right account | T | `get_connection_info` | Register an agency or business | [Directions only](#account-and-device-destinations) | — | — |
| help.w002 | Get back in | T | `get_connection_info` | Sign in with password or identity provider | [Directions only](#account-and-device-destinations) | — | — |
| help.w003 | Recover a password | T | `get_connection_info` | Recover credentials | [Directions only](#account-and-device-destinations) | — | — |
| help.w004 | Finish provider sign-up | T | `get_connection_info` | Complete sign-up and any pending checks | [Directions only](#account-and-device-destinations) | — | — |
| help.w005 | Join as a director | T | `get_connection_info` | Accept director invitation and set credentials | [Directions only](#account-and-device-destinations) | — | — |
| help.w006 | Join an existing team | T | `get_connection_info` | Accept negotiator invitation and set credentials | [Directions only](#account-and-device-destinations) | — | — |
| help.w007 | Handle an invitation to move | T | `get_connection_info` | Accept move and verify identity | [Directions only](#account-and-device-destinations) | — | — |
| help.w008 | Start without sales | P | `list_sales` `list_client_agencies` `get_personal_settings` | First-use Hub, sample and membership setup | [Personal connections and setup](#account-setup-and-connections) | — | — |
| help.w009 | Find a page or file | D | `search_help` `search_sales` | Verify the handoff and page names in each hosted client | [Page shortcuts](#page-shortcuts-and-reminders) and [file search](#finding-sales-across-pages) | — | — |
| help.w010 | See a colleague’s file | D | `list_sales` `search_sales` `get_sale_details` | Recheck owned, assigned, wider and denied files on the integrated build | [Local access comparison](#file-access-release-check) | — | — |
| help.w011 | Understand the business book | D | `list_sales` `list_client_agencies` | Compare member, wider, owner and disconnected books | [Pilot](../../../scripts/mcp-pilot-verify.ts) subset | — | — |
| help.w012 | Work from the Hub | P | `get_pipeline_overview` `get_work_queue` `get_sale_tasks` `preview_manage_sale_activity` `manage_sale_activity` | Diary, prompts and shared snoozes. Check the remaining Hub cards and care | [Hub checks](#hub-diary-and-file-follow-up) · [Queue signals, counts and assigned scope](../../../scripts/mcp-canonical-verify.ts) · [Expected exchange](#expected-exchange-dates) | — | — |
| help.w013 | Interpret counts and alerts | D | `get_notifications` `get_work_queue` `preview_change_personal_settings` `change_personal_settings` | Verify separate page counts and explicit bell clearing across devices | [Bell menu and count](#bell-checks) · [Clearing and page counts](#bell-read-decisions-and-page-counts) · [Reply alerts](#activity-reply-alerts) | — | — |
| help.w014 | Use the weather card | D | `get_personal_settings` `preview_change_personal_settings` `change_personal_settings` | Personal location, clear and forecast. Real provider check open | [Simulated forecast](../../../scripts/mcp-pilot-verify.ts) | — | — |
| help.w015 | Find recent changes | D | `get_recent_updates` `get_personal_settings` `preview_change_personal_settings` `change_personal_settings` | Audience-filtered updates and separate mark seen | [Pilot](../../../scripts/mcp-pilot-verify.ts) agency and business | — | — |
| help.w016 | Add a sale | D | `preview_create_sale` `create_sale` | Compare assignment, intake options, duplicates and downstream setup | [Joint parties, duplicate checks, price, replay and incomplete setup](../../../scripts/local-acceptance.ts) | — | — |
| help.w017 | Start work for a client | D | `list_client_agencies` `preview_create_sale` `create_sale` | Client connection and any billing intervention | [Outsourced file ownership, one fee entry and held introduction](../../../scripts/local-acceptance.ts) | — | — |
| help.w018 | Resume or abandon a draft | P | `get_sale_drafts` `preview_change_sale_draft` `change_sale_draft` `preview_replace_buyer` `replace_buyer` | Check earlier drafts separately. Removal with papers and promotion remain in TSP | [Author and revision checks](#private-new-sale-drafts) · [Earlier drafts](#earlier-agency-drafts) · [Price history and EPC](#property-information) · [Saved draft transfer](#joint-buyers-and-memorandum) | — | — |
| help.w019 | Use a memorandum of sale | P | `get_sale_drafts` `preview_read_draft_memo` `read_draft_memo` `preview_replace_buyer` `replace_buyer` | Upload, extraction, standalone attachment and new file submission stay in TSP | [Current draft only](#draft-memorandum) · [Saved draft transfer](#joint-buyers-and-memorandum) | — | — |
| help.w020 | Bring in an existing sale | D | `get_import_steps` `preview_import_existing_sale` `import_existing_sale` | Enabled agencies only. See [client import](#client-sale-import) for the separate owner route. Self-managed history. Other agents, documents, fees, chain and professional contacts stay in TSP at import | [Existing sale import](#existing-sale-import) | — | — |
| files.find | Find and open a file | D | `list_sales` `search_sales` `get_sale_details` | Check on a changing portfolio in both clients | [File search](#finding-sales-across-pages) and [access](#file-access-release-check) | — | — |
| help.w022 | Understand the property file | P | `get_sale_details` `get_sale_activity` `get_portal_engagement` `preview_manage_sale_activity` `manage_sale_activity` `get_sale_milestones` `get_evidence_log` `get_chain_checkins` `preview_grow_chain` `grow_chain` `prepare_email` `preview_email` `send_email` | Compare all conditional panels and file history | [File overview](#property-and-personal-details) and [linked properties](#linked-sale-reports) · [Client reminders](#linked-move-reminders) · [Discussions](#file-activity-discussions) · [Activity privacy](#activity-privacy-on-a-shared-sale) · [Reply alerts](#activity-reply-alerts) · [Client sharing](#sharing-a-conversation-with-clients) · [Saved updates](#saved-client-updates) · [Summary](#file-summary) · [Property and district](#property-information) | — | — |
| help.w023 | Finish setup | D | `get_sale_details` `preview_amend_sale_details` `amend_sale_details` `preview_manage_sale_activity` `manage_sale_activity` | Check the current buyer and one missing detail at a time. Review history after a claim | [Existing sale setup](#existing-sale-setup) · [Follow-up](#follow-up-after-a-buyer-change) · [Claimed files](#history-after-a-claim) | — | — |
| help.w024 | Correct property details | D | `get_handover` `preview_record_handover` `record_handover` `preview_amend_sale_details` `amend_sale_details` `preview_amend_sale_price` `amend_sale_price` `preview_amend_share_of_freehold` `amend_share_of_freehold` | Check refreshed steps and reminders on staging | [Price, address, tenure and purchase variants](#property-and-personal-details) · [Housing association](#sale-parties) | — | — |
| help.w025 | Update people or solicitors | D | `get_sale_details` `get_sale_contacts` `preview_contact_change` `manage_contact` `preview_assign_solicitor` `assign_solicitor` `preview_assign_broker` `assign_broker` `get_chain_checkins` `preview_grow_chain` `grow_chain` | Check each contact role, partner and onward relationship | [Named approvals, wrong firm, demo, changed person and fees](#sale-outcome-checks) · [Same person](#matching-one-person) · [Unused contacts](#sale-parties) · [Firm history](#property-information) · [Database checks](../../../scripts/mcp-canonical-verify.ts) · [Directory and private details](#adding-professionals-and-correcting-solicitor-details) | — | — |
| help.w026 | Record fees and referrals | D | `get_sale_details` `preview_amend_sale_details` `amend_sale_details` `preview_replace_buyer` `get_buyer_history` `get_referral` `preview_amend_referral_fee` `amend_referral_fee` | Verify referral review and amounts in the integrated file and both clients | [Selling fee and roles](#property-and-personal-details) · [Outgoing fees](#replacement-referrals) · [Referral fees](#referral-fees-by-side-and-buyer) | — | — |
| help.w027 | Change who handles a sale | D | `get_sale_tasks` `preview_assign_file` `assign_file` | Retest actual fees and changes in access on staging | [Director transfer, changed owner, invalid agency and replay](../../../scripts/mcp-canonical-verify.ts) · [People](#team-assignments) · [Company handover](#progression-service-changes) | — | — |
| help.w028 | Pause or withdraw a sale | D | `get_chain_checkins` `preview_manage_sale_activity` `manage_sale_activity` `get_automation_state` `preview_change_status` `change_status` | Test hold, withdraw and resume against chain and reminder effects | [Hold, resume, withdrawal and restored buyer reminder](#sale-outcome-checks) and [hold details](#hold-details-verification) · [Chain notices](#personal-chain-notices) | — | — |
| help.w029 | Handle a replacement buyer | D | `get_sale_drafts` `preview_replace_buyer` `replace_buyer` `get_buyer_history` `get_sale_details` `preview_manage_sale_activity` `manage_sale_activity` | Check all retained history, setup notes, chain reminders and pending mail on the integrated revision | [Pilot](../../../scripts/mcp-pilot-verify.ts) subset · [Outgoing fees](#replacement-referrals) · [Saved draft transfer](#joint-buyers-and-memorandum) · [Follow-up](#follow-up-after-a-buyer-change) | — | — |
| help.w030 | Record the introductory call | D | `get_personal_settings` `preview_change_personal_settings` `change_personal_settings` `get_handover` `preview_record_handover` `record_handover` | Check costs in TSP. Recheck care timing and notifications after approval | [Pilot](../../../scripts/mcp-pilot-verify.ts) covers separate notes, moves, completion and stale approvals · [Buyer answers](#sale-parties) | — | — |
| help.w031 | Keep a note or send email | D | `get_personal_settings` `get_sticky_notes` `preview_manage_sticky_note` `manage_sticky_note` `add_sale_note` `get_sale_activity` `preview_manage_sale_activity` `manage_sale_activity` `prepare_email` `preview_email` `send_email` `get_correspondence` `preview_resolve_email_suggestion` `resolve_email_suggestion` | Personal contact history, positioning sticky notes and follow-ups | [Pilot](../../../scripts/mcp-pilot-verify.ts) sticky changes and held email · [Suggestions](#suggestions-on-incoming-emails) · [Discussions](#file-activity-discussions) · [Activity privacy](#activity-privacy-on-a-shared-sale) · [Reply alerts](#activity-reply-alerts) · [Client sharing](#sharing-a-conversation-with-clients) · [Saved updates](#saved-client-updates) · [Signatures](#email-signatures-and-sign-offs) | — | — |
| help.w032 | Invite or re-invite a client | D | `preview_invite_to_portal` `invite_to_portal` `get_portal_engagement` | Verify signed-in list and monitored delivery in both hosted clients | [Single held invite, replay and portal link rotation](../../../scripts/mcp-canonical-verify.ts) · [Invitations](#portal-invitations-and-resends) | — | — |
| help.w033 | Add and find documents | P | `get_documents` `preview_read_document` `read_document` | Upload, large files and native rendering after per-document consent | [Sharing subset](../../../scripts/mcp-pilot-verify.ts), simulated storage | — | — |
| help.w034 | Find file conversations | P | `get_correspondence` `search_inbound_correspondence` | Verify eligible message channels and thread replies | [Filed email, other agency denial and loss of access](#sale-outcome-checks) | — | — |
| help.w035 | Retired chat integration | X | — | Withdraw the guide. No connector or automatic to-dos | [Retirement and refusal](#retired-integration) | — | — |
| help.w036 | Confirm what has happened | D | `get_sale_milestones` `preview_milestone_confirmation` `confirm_milestone` `get_checkpoints` `preview_checkpoint` `manage_checkpoint` `preview_manage_booking` `manage_booking` | Exercise step-specific details, dependencies and date rules | [Checkpoint read, blocked side and unapproved change refused](../../../scripts/mcp-canonical-verify.ts) and [reminder cases](#clearing-a-reminder) · [Search dates](#expected-search-results) · [Direct bookings](#direct-bookings) | — | — |
| help.w037 | Skip a step or correct an error | P | `preview_set_not_required` `set_not_required` `preview_reverse_milestone` `reverse_milestone` `preview_undo_milestone` `undo_milestone` `preview_retain_position` `confirm_retain_position` | Other reversal and skip consequences, both hosted clients | [Mortgage steps](#mortgage-steps) | — | — |
| help.w038 | Read progress and outstanding work | D | `get_sale_milestones` `get_evidence_log` `get_checkpoints` | Compare roles, recorded and missing rows on staging | [Weighted progress](#file-progress) and [blocking checkpoint](../../../scripts/mcp-canonical-verify.ts) | — | — |
| help.w039 | Update survey or valuation | D | `preview_manage_booking` `manage_booking` `preview_milestone_confirmation` `confirm_milestone` `prepare_email` `preview_email` `send_email` `get_sale_contacts` `preview_manage_sale_activity` `manage_sale_activity` | Verify booking, outcome, changed date and diary in staging | [Survey confirmation, move, keys and desktop valuation](#sale-outcome-checks) · [Direct bookings](#direct-bookings) · [Survey access](#survey-access) · [Quote form](#survey-quote-form) | — | — |
| help.w040 | Get ready to exchange | P | `preview_confirm_exchange` `confirm_exchange` `get_sale_milestones` `preview_reply_to_exchange_fee` `reply_to_exchange_fee` `preview_change_exchange_plan` `change_exchange_plan` | Exchange day and remaining exceptions | [Both sides on a prepared sale](#sale-outcome-checks) · [Exchange fee requests](#exchange-fee-requests) · [Expected exchange](#expected-exchange-dates) | — | — |
| help.w041 | Correct a planned date | D | `get_handover` `preview_record_handover` `record_handover` | Check the [diary](#planned-completion-dates), changes and corrections on each client | [Sale outcomes](../../../scripts/mcp-pilot-verify.ts) | — | — |
| completion.confirm | Confirm actual completion | D | `preview_confirm_completion` `confirm_completion` | Check actual date, prior exchange, changed plans and duplicates | [Pre-exchange refusal, changed date, other connection, replay and both sides](#sale-outcome-checks) | — | — |
| help.w112 | Record key collection | D | `get_handover` `preview_record_handover` `record_handover` | Check collection and correction on exchanged and completed sales | [Pilot](../../../scripts/mcp-pilot-verify.ts) | — | — |
| help.w043 | Read the diary and performance | D | `get_reporting` `get_pipeline_overview` | Compare diary, completed records, audience fees and samples in both clients | [Completions](#completion-diary-and-performance) | — | — |
| help.w044 | Start or locate a chain | D | `get_chain_workspace` `get_chain_status` `preview_grow_chain` `grow_chain` `get_work_queue` `preview_manage_sale_activity` `manage_sale_activity` | [Prompt dismissal](#hub-diary-and-file-follow-up). First-use permissions and managed accounts | [Chain setup](#chain-setup-verification) · [Matching sales and agents](#matching-sales-and-agents) · [Map](#chain-journeys) · [Database checks](../../../scripts/mcp-canonical-verify.ts) | — | — |
| help.w045 | Connect or rearrange a link | D | `get_chain_workspace` `preview_manage_chain_structure` `manage_chain_structure` `set_chain_solicitor` `get_chain_checkins` `preview_manage_sale_activity` `manage_sale_activity` `preview_grow_chain` `grow_chain` | Shared links, branches and alternative role checks | [No chain and ordering](#chain-setup-verification) · [Same person](#matching-one-person) · [Private label and note checks](#search-details-labels-and-solicitor-notes) · [Matching sales and agents](#matching-sales-and-agents) · [Database checks](../../../scripts/mcp-canonical-verify.ts) | — | — |
| help.w046 | Invite a neighbouring agent | D | `get_chain_checkins` `preview_manage_sale_activity` `manage_sale_activity` `preview_invite_chain_neighbour` `invite_chain_neighbour` | [Agent changes](#search-details-labels-and-solicitor-notes), audience and delivery restrictions | [Approval, held invitation, replay and link revocation](../../../scripts/mcp-canonical-verify.ts) · [Chain notices](#personal-chain-notices) | — | — |
| help.w047 | Respond to an invitation | T | `get_connection_info` | Claim, authenticate, confirm or decline invitation | [Directions only](#account-and-device-destinations) | — | — |
| help.w048 | Chase a link and mark readiness | P | `get_chain_assessment` `get_chain_checkins` `preview_manage_sale_activity` `manage_sale_activity` `mark_chain_chased` `mark_chain_complete` `confirm_chain_ready` `log_chain_update` `save_chain_intel` `set_chain_progress` `preview_chain_resolution` `confirm_chain_resolution` `prepare_email` `preview_email` `send_email` `preview_grow_chain` `grow_chain` | [Agent email](#chasing-another-agent-in-the-chain), neighbour settings, hosted delivery and conflicts | [Private progress and chasing](#chain-setup-verification) and [linked sale reports](#linked-sale-reports) · [Private label and note checks](#search-details-labels-and-solicitor-notes) · [Group email](#group-chain-messages) | — | — |
| help.w049 | Understand a missing queue | D | `search_help` | Test hosted access explanations. Check work and delayed reminders separately. | [History and assignment](#page-shortcuts-and-reminders) | — | — |
| help.w050 | Clear a reminder | D | `get_work_queue` `get_sale_tasks` `preview_milestone_confirmation` `confirm_milestone` | Check both clients, special approvals and reminders without a target step | [Selected task, approval and retry](#clearing-a-reminder) | — | — |
| help.w051 | Delay or bring back reminders | D | `manage_chase` | Test named selections, skipped tasks, extension and the UK wake boundary in both clients | [Delay and wake checks](#delay-and-wake-checks) | — | — |
| help.w052 | Chase without duplicating contact | D | `get_automation_state` `manage_chase` `get_email_activity` | Compare early starts, the first portal notice and selected steps in both clients | [Manual record and genuine delivery](#chase-timeline) · [Preview](#forecasts-and-combined-reminders) · [Mark chased](#starting-and-marking-chases) | — | — |
| help.w053 | Inspect a chase timeline | D | `get_automation_state` `get_email_activity` `preview_manage_pending_email` `manage_pending_email` | Compare held and delivered mail, future actions and agency tab access in both hosted clients | [Timeline cases](#chase-timeline) · [Wording and skips](#planned-chase-wording-and-skips) | — | — |
| help.w054 | Find the next enquiry to act on | D | `get_enquiries` `get_work_queue` | Check list, summary and latest movement against each client | [Enquiries queue](#enquiries-queue) | — | — |
| help.w055 | Record progress or satisfaction | D | `manage_enquiry` `confirm_milestone` | Check side, client wording, delivery and satisfaction in both clients | [Outstanding note](#enquiry-notes-dates-and-history) and [movement, replies, next side, touch and pack hold](../../../scripts/mcp-canonical-verify.ts) · [Review and closure](#enquiry-replies-and-satisfaction) | — | — |
| help.w056 | Chase a solicitor or defer | D | `preview_enquiry_chase` `send_enquiry_chase` `manage_enquiry` | Check external delivery and both manual logging paths | [Reminders, failures and earlier buyers](#enquiry-notes-dates-and-history) and [logged chase](../../../scripts/mcp-canonical-verify.ts) · [Database checks](../../../scripts/mcp-canonical-verify.ts) | — | — |
| help.w057 | Find clients due an update | D | `get_client_care` `get_work_queue` | Check joint sides, working days and Hub scope | [Pilot](../../../scripts/mcp-pilot-verify.ts) | — | — |
| help.w058 | Understand what restarts contact | D | `get_client_care` `get_sale_activity` `get_correspondence` | Compare the file history, voicemail and later bounces in both clients | [Pilot](../../../scripts/mcp-pilot-verify.ts) · [Contact timing](#why-a-client-is-due-contact) | — | — |
| help.w059 | Defer, pause or change frequency | D | `get_personal_settings` `preview_change_personal_settings` `change_personal_settings` `get_client_care` `preview_manage_client_care` `manage_client_care` | Personal reminder defaults and side overrides. Check calendar and holiday variants | [Pilot](../../../scripts/mcp-pilot-verify.ts) | — | — |
| help.w060 | Promise a callback | D | `get_client_care` `preview_manage_client_care` `manage_client_care` | Check the private phone record and linked task | [Pilot](../../../scripts/mcp-pilot-verify.ts) | — | — |
| help.w061 | Fix missing contact details | D | `get_client_care` `get_sale_contacts` `preview_manage_client_care` `manage_client_care` | Check review and Activity for both clients | [Joint contacts](#client-care-contact-details) | — | — |
| help.w062 | Create a personal or file task | D | `create_task` `preview_change_personal_settings` `change_personal_settings` | Compare Inbox, dated, file and unlinked to-dos on both clients | [Personal to-dos](#personal-to-dos) · [Previous due date](#putting-an-overdue-date-back) | — | — |
| help.w063 | Assign or request work | D | `manage_task` `get_sale_tasks` `get_personal_settings` `preview_change_personal_settings` `change_personal_settings` | Check the current route, role and version after a handover. Check general notes separately | [Eligible colleague and deactivated or wrong agency refusal](../../../scripts/mcp-canonical-verify.ts) · [Task requests](#task-requests-and-reminders-to-colleagues) · [Team note](#general-note-to-the-team) · [Previous due date](#putting-an-overdue-date-back) | — | — |
| help.w064 | Finish, restore or delete | P | `complete_task` `manage_task` `preview_change_personal_settings` `change_personal_settings` | The latest overdue date needs a new review. Check shared reviews separately. Creator-only deletion stays in TSP | [Personal](#personal-to-dos) and [file reopening](../../../scripts/mcp-canonical-verify.ts) · [Task requests](#task-requests-and-reminders-to-colleagues) · [Previous due date](#putting-an-overdue-date-back) | — | — |
| help.w065 | Find a task or understand an alert | P | `get_sale_tasks` `amend_task` `reschedule_task` `snooze_task` `get_personal_settings` | Shared queue and reminder history | [Unlinked task search](#personal-to-dos) · [Task requests](#task-requests-and-reminders-to-colleagues) | — | — |
| help.w066 | Follow updates across files | D | `get_recent_updates` `get_sale_activity` | Check role filters, stage labels and recent history on each client | [Updates](#updates-across-files) | — | — |
| help.w067 | Send, schedule or continue email | D | `prepare_email` `preview_email` `send_email` `get_pending_emails` `preview_manage_pending_email` `manage_pending_email` | Attachments, provider routes and role variations | [Composer](#composed-email-verification) · [Client reminders](#linked-move-reminders) · [Survey access](#survey-access) · [Group email](#group-chain-messages) | — | — |
| help.w068 | Find an automated email | D | `get_automation_state` `get_pending_emails` `get_email_activity` `preview_manage_pending_email` `manage_pending_email` | Check forecast filters, digest edits, other notification types and export | [History, problems and search](#auto-emails-history-and-problems) · [Individual messages](#individual-auto-email-previews-and-edits) · [Estimates](#forecasts-and-combined-reminders) · [Review tray](#review-before-send) · [Insights](#auto-emails-by-file-and-delivery) | — | — |
| mail.pending.move | Move a pending email | D | `get_pending_emails` `preview_manage_pending_email` `manage_pending_email` | Check calendar rollover. Due, held and sending messages cannot be moved through the assistant | [Send now](#send-now) · [Pilot](../../../scripts/mcp-pilot-verify.ts) | — | — |
| help.w113 | Stop a pending email | D | `get_pending_emails` `preview_manage_pending_email` `manage_pending_email` | Check cancellation before and during handoff. Check own scheduled messages separately from automatic and parked mail | [Send now](#send-now) · [Pilot](../../../scripts/mcp-pilot-verify.ts) · [Review tray](#review-before-send) | — | — |
| help.w070 | Send now or diagnose failure | D | `get_pending_emails` `get_email_activity` `preview_manage_pending_email` `manage_pending_email` | Check grouped updates, other mail types and provider details | [Problems and withheld emails](#auto-emails-history-and-problems) · [Retry](#failed-client-email-retry) · [Send now](#send-now) · [Reminder](#immediate-chase-reminder) · [Review tray](#review-before-send) | — | — |
| help.w071 | Pause the right automation | D | `manage_chase` `change_status` `get_automation_state` `preview_amend_sale_details` `amend_sale_details` | Compare audience, contact, step and file-level switches on staging | [Client settings](#client-settings-verification) and [File, seller and individual contact pause and resume](../../../scripts/mcp-canonical-verify.ts) | — | — |
| help.w072 | File an incoming message | D | `search_inbound_correspondence` `get_correspondence` `get_personal_settings` `preview_change_personal_settings` `change_personal_settings` | Connected mailbox search, provider originals and attachments | [Needs filing](#needs-filing-verification) · [Check now](#checking-a-connected-inbox) | — | — |
| help.w073 | Understand background activity | D | `get_automation_state` `get_email_activity` | Chase pause, file outcome and health. Check other scheduled events separately. Keep the job ledger restricted | [Coverage and schedule](#automatic-email-activity-and-coverage) · [File activity](#auto-emails-by-file-and-delivery) | — | — |
| help.w074 | Find a solicitor or broker | D | `find_solicitor` `find_broker` `preview_contact_change` `manage_contact` | Verify directory results under both scopes | [Director and negotiator, demo people and firms excluded](#sale-outcome-checks) · [Directory and private details](#adding-professionals-and-correcting-solicitor-details) | — | — |
| help.w075 | Maintain a preferred partner | D | `get_business_settings` `preview_change_business_settings` `change_business_settings` `find_solicitor` | Verify shared contact, file visibility, fee agreements and partner profiles in each client | [Director checks](#preferred-partners) | — | — |
| help.w076 | Understand performance and time periods | D | `get_reporting` `get_business_settings` `preview_change_business_settings` `change_business_settings` | Check remaining panels, fee audience and integrated charts | [Performance periods and fee comparison](#completion-diary-and-performance) · [Forecast](#monthly-fee-target) · [Analytics](#reporting-periods-and-team-figures) | — | — |
| help.w077 | Maintain personal details | P | `get_personal_settings` `preview_change_personal_settings` `change_personal_settings` | Profile fields with review. Sign-in address and photos stay in TSP | [Job title](../../../scripts/mcp-pilot-verify.ts) · [Personal connections and setup](#account-setup-and-connections) · [Signatures](#email-signatures-and-sign-offs) | — | — |
| help.w078 | Secure or recover access | T | `get_connection_info` | Password, two-factor and session management | [Directions only](#account-and-device-destinations) | — | — |
| help.w079 | Request data or account changes | T | `get_connection_info` | Export personal data or request deletion | [Directions only](#account-and-device-destinations) | — | — |
| help.w080 | Invite and manage colleagues | P | `get_business_settings` `preview_change_business_settings` `change_business_settings` | Agency rename and file visibility. Invitation list checked. Membership changes remain in TSP | [Team scope](../../../scripts/mcp-pilot-verify.ts) · [Invitation list](#team-assignments) | — | — |
| help.w081 | Respond to a business connection | D | `get_business_settings` `preview_change_business_settings` `change_business_settings` | Compare the Hub request and result, assigned access and rates in each client | [Director decision](#agency-requests) | — | — |
| help.w082 | Manage agency billing | P | `get_billing` `get_business_settings` | Page through older bills. Check credits and preview availability. Terms and payments stay in TSP | [Current month and credits](#agency-billing-and-invoice-records) · [Signed-in page](#signed-in-billing-pages) | — | — |
| help.w083 | Missing alerts | P | `get_notifications` `get_personal_settings` `preview_change_personal_settings` `change_personal_settings` | Individual alert changes covered. Device and delivery checks remain | [Independent choices](../../../e2e/mcp-auth-roundtrip.spec.ts) | — | — |
| help.w084 | Install and enable notifications | T | `get_connection_info` | Install on device and grant notification permission | [Directions only](#account-and-device-destinations) | — | — |
| help.w085 | Connect or repair a mailbox | P | `get_personal_settings` `preview_change_personal_settings` `change_personal_settings` | Check one personal inbox. Connect, repair and authorise a provider in TSP | [Personal connections and setup](#account-setup-and-connections) · [Reply inbox](#client-reply-inbox) · [Check now](#checking-a-connected-inbox) · [Personal sender](#choosing-a-personal-sender) | — | — |
| help.w086 | Request a CRM connection | D | `get_support` `preview_manage_support` `manage_support` | Check listed and custom products, original requester and duplicate handling | [Interest only](#agency-requests) | — | — |
| help.w087 | Set who sends emails | P | `get_personal_settings` `preview_change_personal_settings` `change_personal_settings` | Check the sender and turn off sending. Enable and verify in TSP | [Personal status](#personal-sending-addresses) · [Personal sender](#choosing-a-personal-sender) | — | — |
| help.w088 | Edit or reset a template | D | `get_personal_settings` `preview_change_personal_settings` `change_personal_settings` `get_business_settings` `preview_change_business_settings` `change_business_settings` | Private copy, edit, remove and switch visibility. Rich formatting and automated copy remain open | [Template checks](../../../scripts/mcp-pilot-verify.ts) | — | — |
| help.w089 | Set automatic chase rules | D | `get_business_settings` `preview_change_business_settings` `change_business_settings` | Six agency switches and client timings. Check live delivery and welcome variants separately | [Switches, isolation and saved schedules](../../../scripts/mcp-pilot-verify.ts) · [Chase sample](#example-for-one-chase-step) · [Email design](#email-studio-designs) | — | — |
| help.w090 | Configure the client experience | D | `get_business_settings` `preview_change_business_settings` `change_business_settings` `get_automation_state` `preview_amend_sale_details` `amend_sale_details` | Check the managing organisation and file overrides in both clients | [Key dates](#client-settings-verification) · [Portal options](#portal-defaults-and-client-views) | — | — |
| help.w091 | Prepare the welcome call | D | `get_business_settings` `preview_change_business_settings` `change_business_settings` `get_personal_settings` `preview_change_personal_settings` `change_personal_settings` | Check personal and agency scripts and resets separately | [Director and negotiator](../../../scripts/mcp-pilot-verify.ts) | — | — |
| clients.first | Add a first client | D | `list_client_agencies` `get_business_settings` `preview_change_business_settings` `change_business_settings` | Managed setup or independent request. Director activation stays in TSP | [Client onboarding](#first-client-agency) | — | — |
| help.w093 | Maintain a client relationship | D | `list_client_agencies` `get_import_steps` `preview_import_existing_sale` `import_existing_sale` `get_business_settings` `preview_change_business_settings` `change_business_settings` | Incoming agency introductions, pending name, removal, reinstatement and eligible imports | [Owner checks](#client-agencies) · [Agency introductions](#incoming-agency-introductions) · [Signatures](#email-signatures-and-sign-offs) · [Imports](#client-sale-import) | — | — |
| help.w094 | Manage agency contacts | D | `get_business_settings` `preview_change_business_settings` `change_business_settings` | Names, visibility, main contact, pending removal and reinstatement. Invitation lifecycle and address changes stay open | [Owner checks](#client-agencies) | — | — |
| help.w095 | Set client terms and defaults | D | `get_business_settings` `preview_change_business_settings` `change_business_settings` | Client rates and owner reply inbox. Check service settings and setup links separately | [Owner checks](#client-agencies) · [Reply inbox](#client-reply-inbox) · [Email design](#email-studio-designs) | — | — |
| help.w096 | Manage the progression team | P | `get_sale_tasks` `preview_assign_file` `assign_file` `get_business_settings` `preview_change_business_settings` `change_business_settings` | Team list and file access. Trial invites, removal and reactivation separately | [Owner access](../../../scripts/mcp-pilot-verify.ts) · [Transfers](#team-assignments) | — | — |
| help.w097 | Set up the business | P | `get_business_settings` `preview_change_business_settings` `change_business_settings` | Name, time display and billing point. Finish VAT in TSP | [Name and short name](../../../scripts/mcp-pilot-verify.ts) · [Invoice settings](#client-invoice-settings) · [Signed-in page](#signed-in-billing-pages) | — | — |
| help.w098 | Manage the platform plan | P | `get_billing` | Full month estimate for an owner. Manage the plan in TSP | [Plan breakdown](#agency-billing-and-invoice-records) · [Signed-in page](#signed-in-billing-pages) | — | — |
| help.w099 | Invoice clients | D | `get_business_settings` `preview_change_business_settings` `change_business_settings` | Verify live delivery and receipt separately. Keep invoice text, bank fields and PDF access in TSP | [Owner list](#client-invoice-ledger) and [payment records](#payment-records-and-completion-reminders) · [Invoice settings](#client-invoice-settings) · [Issue](#email-a-client-invoice) · [Signed-in page](#signed-in-billing-pages) | — | — |
| help.w100 | Set business automation | D | `get_business_settings` `preview_change_business_settings` `change_business_settings` | Verify all six switches with downstream automation and the feature gate | [Weekly updates, timings and presets](../../../scripts/mcp-pilot-verify.ts) · [Chase sample](#example-for-one-chase-step) · [Email design](#email-studio-designs) | — | — |
| help.w101 | Set portal defaults | D | `get_business_settings` `preview_change_business_settings` `change_business_settings` | Verify portal fields and invitations across business and client-managed files | [Costs and invitations](../../../scripts/mcp-pilot-verify.ts) · [Owner policies](#portal-defaults-and-client-views) | — | — |
| help.w102 | Verify a business sender | P | `get_business_settings` `preview_change_business_settings` `change_business_settings` | Check sender and domain status. Verification remains in TSP | [Owner status](#business-sender-status) · [Email design](#email-studio-designs) · [Personal sender](#choosing-a-personal-sender) | — | — |
| templates.share | Share templates | D | `get_personal_settings` `preview_change_personal_settings` `change_personal_settings` `get_business_settings` `preview_change_business_settings` `change_business_settings` | Test all owner and director variations. Sending an email is separate | [Private and shared copies](../../../scripts/mcp-pilot-verify.ts) | — | — |
| help.w104 | Check personal integrations | D | `get_personal_settings` `preview_change_personal_settings` `change_personal_settings` | Status and a one-use check. Provider setup, repair and credentials stay in TSP | [Personal connections and setup](#account-setup-and-connections) · [Reply inbox](#client-reply-inbox) · [Check now](#checking-a-connected-inbox) · [Personal sender](#choosing-a-personal-sender) | — | — |
| help.w105 | Change personal details | D | `get_personal_settings` `preview_change_personal_settings` `change_personal_settings` | Profile fields. Sign-in address and photos stay in TSP | [Four profile fields](#property-and-personal-details) · [Personal connections and setup](#account-setup-and-connections) · [Signatures](#email-signatures-and-sign-offs) | — | — |
| help.w106 | Manage account security | T | `get_connection_info` | Business account password, two-factor and sessions | [Directions only](#account-and-device-destinations) | — | — |
| help.w107 | Choose business alerts | D | `get_personal_settings` `preview_change_personal_settings` `change_personal_settings` | Own choices only. Device permissions in TSP | [Personal choices and business gate](../../../scripts/mcp-pilot-verify.ts) | — | — |
| help.w108 | Ask for help and find a reply | D | `get_support` `preview_manage_support` `manage_support` `preview_read_support_attachment` `read_support_attachment` | Start, reply, mark read and share one approved attachment. Upload in TSP | [Shared receipts and later replies](#shared-support-read-receipts) · [One attachment](#one-support-attachment) | — | — |
| help.w109 | Report an issue or suggest a change | D | `preview_manage_support` `manage_support` | Text issue and suggestion forms. Keep screenshots in TSP | [One linked suggestion](../../../scripts/mcp-pilot-verify.ts) · [Help feedback](#help-feedback-and-guide-ratings) | — | — |
| help.w110 | Change cookie preferences | T | `get_connection_info` | Local consent and cookie preferences | [Directions only](#account-and-device-destinations) | — | — |
| help.w111 | Find relevant guidance | D | `search_help` `preview_manage_support` `manage_support` | Search eligible guides, rate a published version and open support. Replay welcome in TSP | [Pilot](../../../scripts/mcp-pilot-verify.ts) publication, evidence, file and audience · [Help feedback](#help-feedback-and-guide-ratings) | — | — |
| help.w114 | Connect an assistant | P | `get_connection_info` `list_pending_approvals` `check_approval_status` | Account links only. Sign in, connect, revoke and approve in TSP | [Consent, refresh, role and revocation](../../../scripts/mcp-pilot-verify.ts) · [Directions only](#account-and-device-destinations) · [Approved refresh](#file-summary) · [Signatures](#email-signatures-and-sign-offs) | — | — |

## Additional work found in the application

The professional surface includes route groups under account, billing and business settings as well as the main agent routes. Trace the page or drawer to the action and service, including actual write effects and refused roles. Treat redirects as entry points. Exclude development, audit, polish and preview pages, Command, Boardwalk, marketing, consumer portal operation and background workers as operators. Check portal and worker effects triggered by professionals.

- [ ] Hub, quick add, onboarding notices, preferences, dismissals, navigation counts and demo boundaries. Check hub-cards, nav-badges, dismiss-director-joined and agent-preferences.
- [ ] File summary, history drawer, sticky notes, extra property details, surveyor, onward people, contact suggestions, portal preview and consent. Check archived-round, file-summary, property-extras, file-surveyors, onward, onward-people and portal-display.
- [ ] Chain trial, claim, external check-ins and hosted delivery for [group mail](#group-chain-messages). Compare trial-chains, chain-agents and chain-email. [Personal notices](#personal-chain-notices) and linked agent chases have [local evidence](#chasing-another-agent-in-the-chain).
- [ ] Professional referral network, broker callbacks, service provider quote requests and survey recommendations. Verify route availability for each role.
- [ ] Weekly touch, draft updates, forecast targets, chasing voice and no-contact records. Reconcile with the canonical services and real filters.
- [ ] Mailbox filing, signatures, automated mail export, missed messages, delivery receipts, billing adjustments, TSP service migration and sales invoices. Trace server actions and API routes.
- [ ] Test cross-workflow outcomes including start-of-day review, quiet clients, exchange readiness, weekly review and handover. Require exact supporting records and explicit uncertainty.

## Implementation review

The guide list covers professional goals. This second view counts code references that need a decision or a test. Do not add the columns or use them as a percentage of completed work. A single action may offer many choices. A route and action may call the same service.

| Status | Action names | API methods |
| --- | ---: | ---: |
| R | 298 | 78 |
| G | 8 | 26 |
| H | 66 | 42 |
| X | 21 | 29 |

- **R** has a related MCP operation to investigate. It can be a subset. For example, a chain can be created through MCP. Starting a chain and connecting its first neighbour atomically from the Hub needs a separate check.
- **G** needs investigation or implementation. No close operation has been mapped for this step. Include conditional actions, historical controls and preparatory reads in that investigation. Do not create capabilities for disabled features.
- **H** currently uses the signed-in app, a device, a provider or a privileged approval. Keep credentials and payment details in TSP. Changing file visibility requires signed-in review each time. Check each allowed journey into the app and back. File contents require a specific approval for each document.
- **X** includes retired paths. Otherwise it is an implementation detail, timer, background job, other identity or administration. Check the effect in the initiating professional workflow. Do not make a consumer token or worker job callable by an assistant.

The [drift test](../../../__tests__/mcp/professional-workflows.test.ts) checks 66 page files and two layouts including account and business route groups. Following imports identified 393 names across 93 modules. This includes the original 389 named references, `startHubChain` from a dynamic import and three Help page actions. The roster and agency namespace imports led to existing names. Type-only references were excluded. The API scan expands 97 literal paths or prefixes into 147 route files and 175 methods, including sibling routes reached through a shared prefix.

These are source matches. Dynamic code, service calls directly from pages, conditional rendering and entry points outside these roots still need manual reconciliation. A reference can exist in a comment or a parked page. Check eligible and refused users, saved state and side effects before accepting any match. Do not expose this inventory as an API.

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

| Module | R · Related | G · Investigate | H · Current handoff | MCP comparisons | X · Excluded |
| --- | --- | --- | --- | --- | --- |
| [advisor-portal](../../../app/actions/advisor-portal.ts) | — | — | `getAdvisorPortalLinkAction` | — |
| [agency](../../../app/actions/agency.ts) | `updateAgencyNameAction` | — | — | `change_business_settings` |
| [agency-sales-invoice](../../../app/actions/agency-sales-invoice.ts) | `checkAgencyInvoice` `sendAgencySalesInvoice` | — | — | `change_business_settings` `get_business_settings` `preview_change_business_settings` |
| [agent-demo](../../../app/actions/agent-demo.ts) | — | — | `getBusinessAgentDemoUrl` | — |
| [agent-preferences](../../../app/actions/agent-preferences.ts) | `markAgentBellReadAction` `markWhatsNewSeenAction` `updateAgentNotificationPrefAction` `updateAgentPushPrefAction` `updateRetentionEmailOptOutAction` | — | `sendTestPushAction` `updateAgentMobileTheme` `updateAgentNightMode` `updateAgentTheme` `updateAppColour` `updateBrandColor` `updateFileViewMode` `updateGlassPicksAction` `updateGlassStylesAction` `updateThemeMode` | `change_personal_settings` `get_notifications` `preview_change_personal_settings` |
| [archived-round](../../../app/actions/archived-round.ts) | — | — | `getArchivedDocumentUrl` | — |
| [auto-chase-preview](../../../app/actions/auto-chase-preview.ts) | `getAutoChasePreview` | — | — | `get_email_activity` |
| [automated-emails](../../../app/actions/automated-emails.ts) | `cancelPendingEmail` `getMessageForPreview` `movePendingEmail` `sendPendingEmailNow` | — | — | `get_email_activity` `get_pending_emails` `manage_pending_email` `preview_manage_pending_email` |
| [automation](../../../app/actions/automation.ts) | `extendHoldAction` `getEmailForPreview` `loadEmailSettings` `pauseClientEmails` `putFileOnHold` `reactivateFile` `renderEmailPreview` `resumeClientEmails` `saveAgentChasePrefsAction` `setContactEmailsPaused` `setContactStepConfirmPaused` `setEmailAudiencePaused` `setEnquiryChasePaused` `updateAgencyChasePolicy` `updateBusinessChasePolicy` `updateEmailPayload` `updateHoldReasonAction` | — | — | `amend_sale_details` `change_business_settings` `change_status` `get_automation_state` `get_business_settings` `get_email_activity` `manage_chase` `manage_pending_email` `preview_amend_sale_details` `preview_change_status` `preview_manage_pending_email` |
| [billing-adjustments-agency](../../../app/actions/billing-adjustments-agency.ts) | `getMyBillingAdjustments` `respondToBillingAdjustmentAction` | — | — | `get_sale_milestones` `preview_reply_to_exchange_fee` `reply_to_exchange_fee` |
| [booking-confirmation](../../../app/actions/booking-confirmation.ts) | `confirmProvisionalBookingAction` | — | — | `manage_booking` |
| [brokers](../../../app/actions/brokers.ts) | `addBrokerForSaleAction` `addBrokerWithContactAction` `removePreferredBrokerAction` `upsertPreferredBrokerAction` | — | — | `assign_broker` `get_business_settings` `change_business_settings` |
| [chain-agents](../../../app/actions/chain-agents.ts) | `getSavedChainAgents` | — | — | `get_chain_workspace` `manage_sale_activity` `preview_manage_sale_activity` |
| [chain-email](../../../app/actions/chain-email.ts) | `buildChainEmailDraft` | — | — | `prepare_email` `preview_email` `send_email` | `composeChainQuestionsEmail` |
| [chain-intel](../../../app/actions/chain-intel.ts) | `addChainEntryAction` `removeChainNodeSolicitorAction` `saveChainIntelAction` `setChainCompleteAction` `setChainExchangeReadyAction` `setChainNodeSolicitorAction` `setChainNodeTagsAction` `setPlaceholderSearchAction` `toggleChainStepAction` | — | — | `confirm_chain_ready` `get_chain_checkins` `log_chain_update` `manage_sale_activity` `mark_chain_complete` `preview_manage_sale_activity` `save_chain_intel` `set_chain_progress` `set_chain_solicitor` |
| [chain-side-panel](../../../app/actions/chain-side-panel.ts) | `getChainSidePanelData` | — | — | `get_chain_workspace` |
| [chains](../../../app/actions/chains.ts) | `confirmNoChainAction` `markChainLinkChasedAction` `setChainLinkExchangeReadyAction` `undoNoChainAction` | — | — | `mark_chain_chased` `confirm_chain_ready` `preview_grow_chain` `grow_chain` |
| [change-password](../../../app/actions/change-password.ts) | — | — | `changePasswordAction` | — |
| [chase-timeline](../../../app/actions/chase-timeline.ts) | `clearChaseThreadAction` `editChaseThreadAction` `previewChaseEmailAction` `rescheduleChaseThreadAction` `skipChaseThreadAction` | — | — | `get_automation_state` `get_email_activity` `manage_chase` `manage_pending_email` `preview_manage_pending_email` |
| [chase-voice](../../../app/actions/chase-voice.ts) | `resetVoiceProfileAction` | — | — | `change_personal_settings` `get_personal_settings` `preview_change_personal_settings` |
| [checkpoints](../../../app/actions/checkpoints.ts) | `archiveCheckpointAction` `confirmCheckpointAction` `createCheckpointAction` `nudgeCheckpointAction` | — | — | `manage_checkpoint` |
| [client-care](../../../app/actions/client-care.ts) | `changeCare` `promiseCallback` `readHubCareSide` `updateCareContacts` | — | — | `get_client_care` `preview_manage_client_care` `manage_client_care` `manage_contact` |
| [comms](../../../app/actions/comms.ts) | `deleteCommAction` `editCommAction` `getNoteContextAction` `logCommAction` `reactToCommAction` `reactToMilestoneAction` `replyToNoteAction` | — | `logPortalLinkCopiedAction` | `get_sale_activity` `preview_manage_sale_activity` `manage_sale_activity` | `importWhatsAppChatAction` `undoWhatsAppImportAction` |
| [completions](../../../app/actions/completions.ts) | `completeFileAction` `setKeysReleasedAction` | — | — | `confirm_completion` `record_handover` |
| [compose](../../../app/actions/compose.ts) | `getComposeContextAction` `searchComposeSales` `sendComposedEmail` `cancelScheduledComposeEmailAction` `findContinuableThreadAction` `listScheduledComposeEmailsAction` | — | — | `prepare_email` `search_sales` `send_email` `get_pending_emails` `preview_manage_pending_email` `manage_pending_email` |
| [confirm-review-queue](../../../app/actions/confirm-review-queue.ts) | `cancelPendingConfirmEmails` `getPendingConfirmQueueForFile` `sendPendingConfirmEmailsNow` `updateDigestForRecipient` | — | — | `get_pending_emails` `manage_pending_email` `preview_manage_pending_email` |
| [contact-suggestions](../../../app/actions/contact-suggestions.ts) | `applyContactPhoneSuggestionAction` `dismissContactPhoneSuggestionAction` | — | — | `get_correspondence` `preview_resolve_email_suggestion` `resolve_email_suggestion` |
| [contacts](../../../app/actions/contacts.ts) | `createContactAction` `deleteContactAction` `reissuePortalTokenAction` `updateContactAction` | — | `generatePortalTokenAction` | `manage_contact` `preview_contact_change` |
| [crm-connect](../../../app/actions/crm-connect.ts) | `requestCrmConnectionAction` | — | — | `get_support` `manage_support` |
| [delete-my-account](../../../app/actions/delete-my-account.ts) | — | — | `deleteMyAccount` | — |
| [demo](../../../app/actions/demo.ts) | — | — | `getOrCreateDemoSaleAction` | — |
| [demo-tour](../../../app/actions/demo-tour.ts) | — | — | `markDemoTourSeenAction` | — |
| [dismiss-chain-decline](../../../app/actions/dismiss-chain-decline.ts) | `dismissChainDecline` | — | — | `get_chain_checkins` `manage_sale_activity` `preview_manage_sale_activity` |
| [draft-update](../../../app/actions/draft-update.ts) | `saveDraftNoteAction` | `sendDraftClientUpdateAction` | — | `preview_manage_sale_activity` `manage_sale_activity` |
| [email-suggestions](../../../app/actions/email-suggestions.ts) | `applyEmailSuggestionAction` `dismissEmailSuggestionAction` | — | — | `get_correspondence` `preview_resolve_email_suggestion` `resolve_email_suggestion` `preview_milestone_confirmation` `confirm_milestone` `preview_grow_chain` `grow_chain` |
| [email-templates](../../../app/actions/email-templates.ts) | `createEmailTemplate` `deleteEmailTemplate` `duplicateEmailTemplate` `getMyTemplateFooter` `getTemplatePreviewContext` `listEmailTemplates` `updateEmailTemplate` | — | — | `get_personal_settings` `get_business_settings` `change_personal_settings` `change_business_settings` |
| [enquiries](../../../app/actions/enquiries.ts) | `getEnquiryChaseEmailAction` `getEnquiryHistoryAction` `logEnquiryChaseAction` `logEnquiryMovementAction` `markEnquiriesRaisedAction` `markEnquiriesSatisfiedAction` `markEnquiryChasedAction` `markRaiseChasedAction` `sendEnquiryChaseAction` `setEnquiryExpectedDateAction` `setEnquiryPackHoldAction` `setEnquiryOutstandingAction` `setEnquirySnoozeAction` `snoozeEnquiryRaiseAction` | — | — | `get_enquiries` `manage_enquiry` `send_enquiry_chase` `confirm_milestone` |
| [exchange-day](../../../app/actions/exchange-day.ts) | — | `cancelExchangeDayAction` `startExchangeDayAction` | — | — |
| [experimental-appearance](../../../app/actions/experimental-appearance.ts) | — | — | `setExperimentalAppearanceAction` | — |
| [export-my-data](../../../app/actions/export-my-data.ts) | — | — | `exportMyData` | — |
| [file-hero-contacts](../../../app/actions/file-hero-contacts.ts) | `getFileHeroContactsAction` | — | — | `get_sale_contacts` |
| [file-preview](../../../app/actions/file-preview.ts) | `getFilePreviewExtras` | — | — | `get_sale_details` |
| [file-summary](../../../app/actions/file-summary.ts) | `getFileSummaryAction` `refreshFileSummaryAction` | — | — | `get_sale_details` `preview_manage_sale_activity` `manage_sale_activity` |
| [file-surveyors](../../../app/actions/file-surveyors.ts) | `getSavedSurveyors` | — | — | `preview_manage_booking` `preview_milestone_confirmation` `confirm_milestone` |
| [forecast-target](../../../app/actions/forecast-target.ts) | `setAgencyMonthlyFeeTarget` | — | — | `change_business_settings` `get_business_settings` `get_reporting` `preview_change_business_settings` |
| [future-glass-automated-emails](../../../app/actions/future-glass-automated-emails.ts) | `getFutureGlassEmailPreview` `getFutureGlassForecastPreview` | — | — | `get_email_activity` |
| [help (page)](../../../app/agent/help/actions.ts) | `helpSignal` `loadHelp` | — | `beginSupport` | `manage_support` `preview_manage_support` `search_help` |
| [hub-cards](../../../app/actions/hub-cards.ts) | `dismissHubCardAction` | — | — | `get_work_queue` `manage_sale_activity` `preview_manage_sale_activity` |
| [intro-call](../../../app/actions/intro-call.ts) | `completeIntroCallAction` `getIntroCallDataAction` `saveClientCostsAgentAction` `saveIntroCallNotesAction` `saveMoveInfoAgentAction` | — | — | `get_handover` `preview_record_handover` `record_handover` |
| [invite-director](../../../app/actions/invite-director.ts) | — | — | `cancelDirectorInvitation` `inviteDirector` `resendInvitation` | — |
| [invite-negotiator](../../../app/actions/invite-negotiator.ts) | — | — | `cancelNegotiatorInvitation` `inviteNegotiator` `resendNegotiatorInvitation` | — |
| [join-requests](../../../app/actions/join-requests.ts) | — | — | `approveJoinRequestAction` `rejectJoinRequestAction` | — |
| [manual-tasks](../../../app/actions/manual-tasks.ts) | `createFutureGlassManualTaskAction` `createManualTaskAction` `nudgeTaskAction` `updateFutureGlassManualTaskAction` `updateManualTaskAction` | — | `deleteManualTaskAction` | `amend_task` `change_personal_settings` `complete_task` `create_task` `get_personal_settings` `get_sale_tasks` `manage_task` `preview_change_personal_settings` `reschedule_task` | `dismissPossiblePromiseAction` `promotePossiblePromiseAction` |
| [messaging](../../../app/actions/messaging.ts) | — | `fetchStaffSideAction` `markStaffConversationReadAction` `sendStaffMessageAction` | — | — |
| [migrate-sale](../../../app/actions/migrate-sale.ts) | `migrateBoardwalkSaleAction` | — | — | `get_import_steps` `preview_import_existing_sale` `import_existing_sale` |
| [milestones](../../../app/actions/milestones.ts) | `changeBookingDateAction` `confirmDiaryEventAction` `confirmExchangeReconciliationAction` `confirmMilestoneAction` `executeUndoMilestoneAction` `getExchangeReconciliationList` `getUndoImpactAction` `markNotRequiredAction` `reconcileClaimMilestonesAction` `reinstateAsMortgageBuyerAction` `reverseMilestoneAction` `setSearchesExpectedBackAction` | — | — | `confirm_exchange` `confirm_milestone` `get_sale_details` `manage_booking` `manage_sale_activity` `preview_manage_sale_activity` `reverse_milestone` `set_not_required` `undo_milestone` |
| [nav-badges](../../../app/actions/nav-badges.ts) | `getNavBadgeCountsAction` | — | — | `get_notifications` |
| [neighbour-chase](../../../app/actions/neighbour-chase.ts) | `draftLinkChaseAction` `draftNeighbourChaseAction` `getLinkChaseContextAction` `getNeighbourChaseContextAction` `sendLinkChaseAction` `sendNeighbourChaseAction` `setNeighbourAgentAction` | — | `openLinkChaseInEmailAction` `openNeighbourChaseInEmailAction` | `manage_chain_structure` `prepare_email` `preview_email` `preview_manage_chain_structure` `send_email` |
| [onward](../../../app/actions/onward.ts) | `confirmOnwardSellerStepAction` `confirmOnwardStepAction` `confirmRelatedBuyerStepAction` `confirmRelatedSaleStepAction` `getOnwardSellerViewAction` `getOnwardTrackerViewAction` `getRelatedBuyerViewAction` `getRelatedSaleViewAction` `openOnwardSellerAction` `openOnwardTrackerAction` `openRelatedBuyerAction` `openRelatedSaleAction` `setOnwardRelatedAddressAction` `setOnwardSellerTypeFactsAction` `setOnwardTypeFactsAction` `setRelatedBuyerTypeFactsAction` `setRelatedSaleTypeFactsAction` `undoOnwardSellerStepAction` `undoOnwardStepAction` `undoRelatedBuyerStepAction` `undoRelatedSaleStepAction` `previewOnwardNudgeAction` `sendOnwardNudgeAction` | — | — | `get_chain_checkins` `preview_grow_chain` `grow_chain` `prepare_email` `preview_email` `send_email` |
| [onward-people](../../../app/actions/onward-people.ts) | `getOnwardMatchContextAny` `saveOnwardPersonTiesAction` | — | — | `get_chain_checkins` `preview_grow_chain` `grow_chain` |
| [pending-inbound](../../../app/actions/pending-inbound.ts) | `dismissPendingEmailAction` `dismissPendingEmailsAction` `filePendingEmailAction` `filePendingEmailsAction` | — | — | `get_personal_settings` `preview_change_personal_settings` `change_personal_settings` |
| [portal](../../../app/actions/portal.ts) | — | — | — | — | `portalSaveCostsAction` `portalSaveSettingsAction` |
| [portal-display](../../../app/actions/portal-display.ts) | `setAgencyAiExplainEmail` `setAgencyAutoInvite` `setAgencyPortalDisplay` `setTransactionKeyDatesOverride` | — | — | `change_business_settings` `get_automation_state` `preview_amend_sale_details` `amend_sale_details` |
| [portal-glass](../../../app/actions/portal-glass.ts) | — | — | `updatePortalGlassPicksAction` | — |
| [portal-invite](../../../app/actions/portal-invite.ts) | `inviteNewClientToPortalAction` `resendPortalInviteAction` | — | — | `invite_to_portal` |
| [portal-preview](../../../app/actions/portal-preview.ts) | — | — | `getOrCreateBusinessPreviewPortalUrl` `getOrCreatePreviewPortalUrl` `regenerateBusinessPreviewLink` `regeneratePreviewLink` | — |
| [professionals](../../../app/actions/professionals.ts) | — | — | — | — | `addProfessionalAction` `removeProfessionalAction` `updateProfessionalAction` |
| [profile](../../../app/actions/profile.ts) | `addProfilePhone` `updateProfileAction` | — | — | `change_personal_settings` | `markProgressorWelcomeSeenAction` `markWelcomeSeenAction` |
| [progression-clients](../../../app/actions/progression-clients.ts) | `addClientAgencyAction` `editClientPersonAction` `makeClientMainContactAction` `reinstateClientAgencyAction` `reinstateClientPersonAction` `removeClientAgencyAction` `removeClientPersonAction` `renameClientAgencyAction` `requestConnectAgencyAction` `respondToConnectionRequestAction` `saveBusinessAutomationAction` `saveInvoiceDesignAction` `saveProgressorChasePrefsAction` `sendClientInvoiceAction` `setBusinessInviteMode` `setBusinessMemberViewAllAction` `setBusinessPortalDefaultAction` `setBusinessShowTimeOnFileToAgentsAction` `setClientFeeModelAction` `setClientInvoicePaidAction` `setClientPersonFileAccessAction` `updateBusinessBillingPointAction` `updateBusinessIdentityAction` `updateBusinessShortNameAction` `updateInvoiceScheduleAction` `withdrawConnectionRequestAction` | — | `cancelBusinessPlanAction` `cancelClientInviteAction` `cancelTeamInviteAction` `createClientSetupLinkAction` `inviteClientColleagueAction` `inviteTeamMemberAction` `reactivateBusinessPlanAction` `reinstateTeamMemberAction` `removeTeamMemberAction` `resendClientInviteAction` `resendClientPersonInviteAction` `resendTeamInviteAction` `syncBusinessSubscriptionAction` `updateBusinessVatAction` | `change_business_settings` `get_business_settings` `preview_change_business_settings` |
| [progression-migration](../../../app/actions/progression-migration.ts) | `migrateSaleAction` | — | — | `get_import_steps` `import_existing_sale` `preview_import_existing_sale` |
| [progressor-network](../../../app/actions/progressor-network.ts) | `respondToNetworkRequestAction` | — | — | `change_business_settings` `get_business_settings` `preview_change_business_settings` | `dismissNetworkRequestAction` `requestConnectProgressorAction` `toggleProgressorSaveAction` `withdrawNetworkRequestAction` |
| [property-extras](../../../app/actions/property-extras.ts) | — | `removePropertyPhotoAction` `setPropertyPhotoAction` | `removeWhatsappGroupInviteUrlAction` `setWhatsappGroupInviteUrlAction` | — |
| [reminder-history](../../../app/actions/reminder-history.ts) | `reminderHistory` | — | — | `get_sale_tasks` |
| [resend-queued-email](../../../app/actions/resend-queued-email.ts) | `resendQueuedEmailAction` | — | — | `get_email_activity` `preview_manage_pending_email` `manage_pending_email` |
| [send-quote-link](../../../app/actions/send-quote-link.ts) | `sendQuoteLinkToBuyerAction` | — | — | `get_sale_contacts` `manage_sale_activity` `preview_manage_sale_activity` |
| [sent-chase-email](../../../app/actions/sent-chase-email.ts) | `getSentChaseEmailAction` | — | — | `get_automation_state` `get_email_activity` |
| [sessions](../../../app/actions/sessions.ts) | — | — | `signOutAllDevicesAction` | — |
| [signature](../../../app/actions/signature.ts) | `applySignatureSourceAction` `previewSignatureAction` `saveSignOffAction` `saveSignatureAction` `sendSignatureTestAction` | — | — | `get_personal_settings` `preview_change_personal_settings` `change_personal_settings` `get_business_settings` `preview_change_business_settings` `change_business_settings` |
| [solicitors](../../../app/actions/solicitors.ts) | `getSolicitorFirmHandlersAction` `addRecommendedSolicitorWithContactAction` `removeRecommendedSolicitorAction` `saveAgencyFirmNoteAction` `upsertRecommendedSolicitorAction` | — | — | `find_solicitor` `get_business_settings` `change_business_settings` |
| [start-hub-chain](../../../app/actions/start-hub-chain.ts) | `startHubChain` | — | — | `grow_chain` |
| [sticky-notes](../../../app/actions/sticky-notes.ts) | `createStickyNote` `deleteStickyNote` `updateStickyNote` | — | — | `get_sticky_notes` `manage_sticky_note` |
| [support](../../../app/actions/support.ts) | `getSupportConversationAction` `listSupportConversationsAction` `markSupportReadAction` `sendSupportMessageAction` `startSupportConversationAction` | — | — | `get_support` `manage_support` |
| [survey-booking](../../../app/actions/survey-booking.ts) | `getSurveyBookingOptions` `recordSurveyBooking` | — | — | `preview_manage_booking` `manage_booking` `preview_milestone_confirmation` `confirm_milestone` |
| [survey-email](../../../app/actions/survey-email.ts) | `buildSurveyorEmailDraft` | — | — | `prepare_email` `preview_email` `send_email` |
| [tasks](../../../app/actions/tasks.ts) | `advanceChaseTaskAction` `advanceManyChaseTasksAction` `chaseNowFromLogAction` `completeTaskAction` `extendReminderSnoozeAction` `getTransactionReminderCountAction` `markStepsChasedAction` `snoozeManyAction` `snoozeTaskAction` `wakeupReminderAction` | — | — | `confirm_milestone` `get_sale_tasks` `manage_chase` `preview_milestone_confirmation` | `runReminderEngineAction` |
| [transaction-summary](../../../app/actions/transaction-summary.ts) | — | — | — | — | `generateTransactionSummaryAction` |
| [transactions](../../../app/actions/transactions.ts) | `acknowledgeRelistAction` `applyRelistFileUpdatesAction` `assignUserAction` `attachRelistMosAction` `changeStatusAction` `clearChainReconnectPendingAction` `clearChainSetupPendingAction` `confirmSaleDetailsAction` `createTransactionAction` `discardDraftAction` `getPriorEarnedReferralAction` `getSaleDetailsDelta` `reassignAgentAction` `recalibrateExchangeDateAction` `recoverSaleSetupAction` `relistTransactionAction` `reviseOverdueExchangeDateAction` `saveAddressAction` `saveAgentFeeAction` `saveBrokerReferralAction` `saveCompletionDateAction` `saveContactEmailAction` `saveDraftAction` `saveHousingAssociationAction` `saveIsShareOfFreeholdAction` `saveOverrideDateAction` `savePriceAction` `savePurchaseTypeAction` `saveSolicitorsAction` `snoozeExchangeReminderAction` `switchServiceTypeAction` `toggleSuppressPortalConfirmEmailsAction` | — | `getSolicitorPortalLinkAction` | `amend_sale_details` `amend_sale_price` `amend_share_of_freehold` `assign_broker` `assign_file` `assign_solicitor` `change_exchange_plan` `change_sale_draft` `change_status` `create_sale` `get_automation_state` `get_buyer_history` `get_handover` `get_sale_details` `get_sale_drafts` `get_sale_milestones` `get_sale_tasks` `get_work_queue` `manage_contact` `manage_sale_activity` `preview_amend_sale_details` `preview_assign_file` `preview_change_exchange_plan` `preview_change_sale_draft` `preview_manage_sale_activity` `preview_record_handover` `preview_replace_buyer` `record_handover` `replace_buyer` |
| [two-factor](../../../app/actions/two-factor.ts) | — | — | `disableTwoFactor` `enableTwoFactor` `getTwoFactorStatus` `startTwoFactorEnrollment` | — |
| [user-weather](../../../app/actions/user-weather.ts) | `setUserWeatherPostcode` | — | — | `get_personal_settings` `change_personal_settings` |
| [welcome-call-script](../../../app/actions/welcome-call-script.ts) | `getAgencyWelcomeCallScriptAction` `getWelcomeCallScriptAction` `updateAgencyWelcomeCallScript` `updatePersonalWelcomeCallScript` | — | — | `get_personal_settings` `change_personal_settings` `get_business_settings` `change_business_settings` |
| [welcome-examples](../../../app/actions/welcome-examples.ts) | — | — | `welcomeFixture` `welcomePreview` `welcomeTest` | — |
| [welcome-journey](../../../app/actions/welcome-journey.ts) | — | — | `checkpointWelcome` `loadWelcome` `welcomeAddresses` | — |
| [whatsapp-cloud](../../../app/actions/whatsapp-cloud.ts) | — | — | — | — | `listThreadMessagesAction` `markThreadReadAction` `sendWaMessageAction` |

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

<details><summary>API method review</summary>

| Method and route | Status | MCP comparisons |
| --- | --- | --- |
| `GET /api/agency/users` | R | `get_sale_tasks` `preview_assign_file` `assign_file` |
| `DELETE /api/agent/agency-logo` | G | — |
| `PATCH /api/agent/agency-logo` | R | `get_business_settings` `preview_change_business_settings` `change_business_settings` |
| `POST /api/agent/agency-logo` | G | — |
| `GET /api/agent/analytics-export` | H | — |
| `GET /api/agent/automated-emails/export` | H | — |
| `DELETE /api/agent/business/invoice-logo` | G | — |
| `POST /api/agent/business/invoice-logo` | G | — |
| `GET /api/agent/business/invoices/[id]/pdf` | H | — |
| `GET /api/agent/chases/preview` | R | `get_business_settings` |
| `GET /api/agent/clients/[agencyId]/inbound` | R | `get_business_settings` |
| `POST /api/agent/clients/[agencyId]/inbound/disconnect` | H | — |
| `POST /api/agent/clients/[agencyId]/inbound/imap` | H | — |
| `GET /api/agent/clients/[agencyId]/inbound/outlook` | H | — |
| `GET /api/agent/clients/[agencyId]/invoice` | H | — |
| `DELETE /api/agent/clients/[agencyId]/logo` | G | — |
| `PATCH /api/agent/clients/[agencyId]/logo` | R | `get_business_settings` `preview_change_business_settings` `change_business_settings` |
| `POST /api/agent/clients/[agencyId]/logo` | G | — |
| `GET /api/agent/clients/[agencyId]/sender` | R | `get_business_settings` |
| `POST /api/agent/clients/[agencyId]/sender/domain` | H | — |
| `POST /api/agent/clients/[agencyId]/sender/domain/[id]/check` | H | — |
| `POST /api/agent/clients/[agencyId]/sender/single` | H | — |
| `GET /api/agent/compose-signature-preview` | R | `get_personal_settings` |
| `POST /api/agent/email-studio/test` | R | `get_business_settings` `preview_change_business_settings` `change_business_settings` |
| `POST /api/agent/email-templates/reset` | R | `preview_change_business_settings` `change_business_settings` |
| `GET /api/agent/email-templates/resolve` | R | `get_business_settings` |
| `POST /api/agent/email-templates/save` | R | `preview_change_business_settings` `change_business_settings` |
| `POST /api/agent/explain-email` | G | — |
| `POST /api/agent/flag` | R | `get_personal_settings` `preview_change_personal_settings` `change_personal_settings` |
| `POST /api/agent/memo-parse` | G | — |
| `POST /api/agent/milestone-emails/reset` | R | `preview_change_business_settings` `change_business_settings` |
| `GET /api/agent/milestone-emails/resolve` | R | `get_business_settings` |
| `POST /api/agent/milestone-emails/save` | R | `preview_change_business_settings` `change_business_settings` |
| `GET /api/agent/notifications` | R | `get_notifications` |
| `GET /api/agent/onboarding-progress` | R | `get_personal_settings` |
| `POST /api/agent/portal-invite-skip` | H | — |
| `DELETE /api/agent/push-subscribe` | H | — |
| `POST /api/agent/push-subscribe` | H | — |
| `POST /api/agent/pwa` | H | — |
| `GET /api/agent/recent-files` | H | — |
| `GET /api/agent/search` | R | `search_sales` |
| `POST /api/agent/send-instructions-email` | G | — |
| `POST /api/agent/settings/email-templates/reset` | R | `preview_change_business_settings` `change_business_settings` |
| `GET /api/agent/settings/email-templates/resolve` | R | `get_business_settings` |
| `POST /api/agent/settings/email-templates/save` | R | `preview_change_business_settings` `change_business_settings` |
| `PATCH /api/agent/settings/email-theme` | R | `get_business_settings` `preview_change_business_settings` `change_business_settings` |
| `POST /api/agent/settings/milestone-emails/reset` | R | `preview_change_business_settings` `change_business_settings` |
| `GET /api/agent/settings/milestone-emails/resolve` | R | `get_business_settings` |
| `POST /api/agent/settings/milestone-emails/save` | R | `preview_change_business_settings` `change_business_settings` |
| `GET /api/agent/settings/sender` | R | `get_business_settings` |
| `POST /api/agent/settings/sender/domain` | H | — |
| `POST /api/agent/settings/sender/domain/[id]/check` | H | — |
| `POST /api/agent/settings/sender/single` | H | — |
| `DELETE /api/agent/signature-image` | G | — |
| `POST /api/agent/signature-image` | G | — |
| `GET /api/agent/team` | R | `get_business_settings` |
| `POST /api/agent/team` | H | — |
| `DELETE /api/agent/team/[id]` | H | — |
| `PATCH /api/agent/team/[id]` | R | `change_business_settings` |
| `POST /api/agent/team/[id]` | H | — |
| `DELETE /api/agent/team/[id]/photo` | G | — |
| `POST /api/agent/team/[id]/photo` | G | — |
| `GET /api/agent/team/pending` | R | `get_business_settings` |
| `POST /api/agent/team/resend-invite` | H | — |
| `GET /api/agent/to-do/assignees` | R | `get_sale_tasks` `get_personal_settings` |
| `DELETE /api/agent/upload-avatar` | G | — |
| `POST /api/agent/upload-avatar` | G | — |
| `POST /api/agent/upload-property-photo` | G | — |
| `GET /api/agent/verified-emails` | R | `get_personal_settings` |
| `DELETE /api/agent/verified-emails/[id]` | H | — |
| `POST /api/agent/verified-emails/[id]` | H | — |
| `POST /api/agent/verified-emails/detect-registrar` | H | — |
| `POST /api/agent/verified-emails/domain` | H | — |
| `POST /api/agent/verified-emails/domain/[id]/check` | H | — |
| `POST /api/agent/verified-emails/inbox` | H | — |
| `POST /api/agent/verified-emails/inbox/confirm` | H | — |
| `GET /api/agent/verified-emails/inbox/verify-link` | H | — |
| `POST /api/agent/whatsapp/auto-tasks` | X | — |
| `POST /api/agent/whatsapp/disconnect` | X | — |
| `POST /api/agent/whatsapp/pair` | X | — |
| `GET /api/agent/whatsapp/status` | X | — |
| `POST /api/ai/chase-followup` | G | — |
| `POST /api/ai/draft-update` | G | — |
| `POST /api/ai/generate-chase` | G | — |
| `POST /api/ai/generate-enquiry-chase` | G | — |
| `POST /api/ai/refine-email` | G | — |
| `GET /api/area-sales` | R | `get_sale_details` `preview_manage_sale_activity` `manage_sale_activity` |
| `POST /api/billing/acknowledge` | H | — |
| `POST /api/billing/business/setup-intent` | H | — |
| `GET /api/billing/invoice-pdf/[invoiceId]` | H | — |
| `GET /api/billing/invoice-pdf/preview` | H | — |
| `POST /api/billing/setup-intent` | H | — |
| `GET /api/broker-firms` | R | `find_broker` |
| `POST /api/broker-firms` | R | `preview_contact_change` `manage_contact` |
| `GET /api/broker-firms/[id]/handlers` | R | `find_broker` |
| `POST /api/broker-firms/[id]/handlers` | R | `preview_contact_change` `manage_contact` |
| `POST /api/chain/dismiss-decline` | R | `get_chain_checkins` `preview_manage_sale_activity` `manage_sale_activity` |
| `POST /api/chain/routes` | R | `get_chain_workspace` `preview_manage_sale_activity` `manage_sale_activity` |
| `GET /api/chains` | R | `grow_chain` `get_chain_workspace` |
| `POST /api/chains` | R | `grow_chain` `get_chain_workspace` |
| `DELETE /api/chains/[id]` | X | — |
| `GET /api/chains/[id]` | R | `get_chain_status` |
| `PATCH /api/chains/[id]` | X | — |
| `GET /api/chains/[id]/link-candidates` | R | `get_chain_workspace` |
| `POST /api/chains/[id]/links` | R | `grow_chain` |
| `DELETE /api/chains/[id]/links/[linkId]` | R | `manage_chain_structure` |
| `PATCH /api/chains/[id]/links/[linkId]` | R | `manage_chain_structure` |
| `POST /api/chains/[id]/links/[linkId]/invite` | R | `invite_chain_neighbour` |
| `POST /api/chains/[id]/links/[linkId]/move` | R | `manage_chain_structure` |
| `DELETE /api/chains/[id]/links/[linkId]/photo` | G | — |
| `POST /api/chains/[id]/links/[linkId]/photo` | G | — |
| `DELETE /api/chains/[id]/links/[linkId]/share` | R | `invite_chain_neighbour` |
| `POST /api/chains/[id]/links/[linkId]/share` | R | `invite_chain_neighbour` |
| `GET /api/chains/activity` | R | `get_chain_workspace` `log_chain_update` |
| `POST /api/chains/activity` | R | `get_chain_workspace` `log_chain_update` |
| `GET /api/chains/link-candidates` | R | `get_chain_workspace` |
| `POST /api/chains/notifications/[notificationId]/respond` | R | `get_chain_checkins` `preview_manage_sale_activity` `manage_sale_activity` |
| `POST /api/chase/send-email` | R | `send_email` `send_enquiry_chase` |
| `GET /api/chase/signature-preview` | R | `get_personal_settings` |
| `DELETE /api/comms` | R | `preview_manage_sale_activity` `manage_sale_activity` |
| `POST /api/comms` | R | `preview_manage_sale_activity` `manage_sale_activity` |
| `POST /api/consent` | H | — |
| `GET /api/cron/client-chase` | X | — |
| `GET /api/cron/solicitor-chase` | X | — |
| `POST /api/feedback` | R | `manage_support` `preview_manage_support` |
| `POST /api/file-time/end` | X | — |
| `POST /api/file-time/heartbeat` | X | — |
| `POST /api/file-time/start` | X | — |
| `POST /api/integrations/imap/connect` | H | — |
| `POST /api/integrations/imap/disconnect` | H | — |
| `POST /api/integrations/imap/send` | R | `get_personal_settings` `preview_change_personal_settings` `change_personal_settings` |
| `GET /api/integrations/imap/status` | R | `get_personal_settings` |
| `POST /api/integrations/imap/sync` | R | `preview_change_personal_settings` `change_personal_settings` |
| `GET /api/integrations/outlook/connect` | H | — |
| `POST /api/integrations/outlook/disconnect` | H | — |
| `GET /api/integrations/outlook/status` | R | `get_personal_settings` |
| `POST /api/integrations/outlook/sync` | R | `preview_change_personal_settings` `change_personal_settings` |
| `GET /api/mcp/oauth/authorize` | H | — |
| `POST /api/mcp/oauth/authorize` | H | — |
| `GET /api/portal/[token]/contact-card` | X | — |
| `POST /api/portal/[token]/followup-tap` | X | — |
| `POST /api/portal/[token]/give-authority` | X | — |
| `POST /api/portal/[token]/pwa` | X | — |
| `POST /api/portal/[token]/time/end` | X | — |
| `POST /api/portal/[token]/time/heartbeat` | X | — |
| `POST /api/portal/[token]/time/start` | X | — |
| `POST /api/portal/[token]/upload-avatar` | X | — |
| `POST /api/portal/[token]/welcome-seen` | X | — |
| `GET /api/portal/calendar-export/[token]` | X | — |
| `POST /api/portal/documents` | X | — |
| `POST /api/portal/documents/upload-url` | X | — |
| `POST /api/portal/explain-email` | X | — |
| `POST /api/portal/invite` | R | `invite_to_portal` |
| `GET /api/portal/manifest/[token]` | X | — |
| `POST /api/portal/milestone` | X | — |
| `DELETE /api/portal/push-subscribe` | X | — |
| `POST /api/portal/push-subscribe` | X | — |
| `GET /api/property-intel` | R | `get_sale_details` `preview_manage_sale_activity` `manage_sale_activity` |
| `POST /api/property-intel-lookup` | R | `get_sale_drafts` `preview_change_sale_draft` `change_sale_draft` |
| `GET /api/solicitor-firms` | R | `find_solicitor` |
| `POST /api/solicitor-firms` | R | `preview_contact_change` `manage_contact` |
| `GET /api/solicitor-firms/[id]/handlers` | R | `find_solicitor` |
| `POST /api/solicitor-firms/[id]/handlers` | R | `preview_contact_change` `manage_contact` |
| `PATCH /api/solicitor-handlers/[id]` | R | `preview_contact_change` `manage_contact` |
| `GET /api/solicitor-intel` | R | `get_sale_details` |
| `GET /api/support/attachments/[attachmentId]` | R | `preview_read_support_attachment` `read_support_attachment` |
| `POST /api/support/attachments/upload-url` | G | — |
| `PATCH /api/transactions/[id]` | R | `amend_sale_details` |
| `GET /api/transactions/[id]/documents` | R | `get_documents` |
| `POST /api/transactions/[id]/documents` | G | — |
| `POST /api/transactions/[id]/documents/upload-url` | G | — |
| `GET /api/transactions/[id]/rounds/[roundId]` | R | `get_buyer_history` |
| `POST /api/transactions/price` | R | `amend_sale_price` |
| `POST /api/transactions/status` | R | `change_status` |
| `GET /api/view-as/stop` | X | — |

</details>

## Staging exercises for each native client

After branch review and staging approval, use two separate disposable sales and test accounts. Leave external delivery intercepted and payments disabled. Record the deployed commit, client, role, date, tool, refusal or saved outcome and a redacted evidence link. Repeat each exercise in Claude and ChatGPT. A local SDK check does not fill either client column.

| Ask the assistant | Confirm independently in TSP | Claude | ChatGPT |
| --- | --- | --- | --- |
| “Pause step emails for just the buyer, then turn off key dates for the seller.” | Review each separately. Compare the email switches, chase choices, real buyer and seller cards and portal date notifications. Repeat as a business member and remove their assignment before saving. | — | — |
| “Show me Needs filing. Put this conversation on the first sale.” | Ask which property first. Check the addresses, people and every subject in TSP. Confirm once and check History. Repeat with a shared subject but no common sale. A second account cannot see the original user's cards. | — | — |
| “Dismiss this one from Needs filing.” | Approve once and check it leaves the list without changing any sale or deleting the original from the mailbox. Test read-only and revoked access. | — | — |
| “Reply to both buyers, copy the solicitor and schedule for tomorrow morning.” | Use test recipients. Check the previous conversation, named addresses, time and message in TSP. Decline first. Approve a fresh request, then compare the scheduled list. | — | — |
| “Cancel my scheduled reply.” | Confirm the exact item in TSP. After approval it should leave both lists. Another user cannot cancel it. A changed address must prevent delivery. | — | — |
| “The buyer of my buyer’s home has received the contract pack. Record the other agent's report.” | Review the linked buyer, check the step in TSP and approve once. Compare the check-in and main sale. Undo separately. Repeat after a different agency claims that sale. | — | — |
| “Neither side needs another sale. Mark this one No chain.” Then ask to reopen setup. | Sign in and approve each decision separately. Verify the sale leaves the setup queue and returns. Try again with a seller buying onward and check TSP refuses it. | — | — |
| “Join this sale to the other one below it.” | Review the order. Change the incoming chain before the assistant saves. Verify the old permission cannot merge both chains. Check all four addresses after a fresh review. | — | — |
| “Add a neighbour above this sale and record that I phoned their agent.” | Check the position and date on the correct file. Check the email queue and the neighbour’s readiness separately. | — | — |
| “I just phoned the buyer. Record the chase, then show me the timeline.” | Find one manual record and one count increase. Check for no sent badge, message link or new email. Retry once. | — | — |
| “Skip only the next seller chase. Then show the wording for the following one.” | Confirm one skip. Check that it preserves wording. Undo the skip, then exercise reset separately. Verify no immediate send. | — | — |
| “Wake this reminder. Is it due yet?” | Compare immediately before and after 6 am UK time. The date must use UK working days. Confirm no send. | — | — |
| “I confirmed the valuation yesterday. It’s booked for next Monday. Clear just that reminder.” | First leave the mortgage application open. Confirm it separately, then review both dates in TSP. Replace the buyer before execution and verify refusal. Repeat with a current buyer and check the selected task is done. | — | — |
| “Book a Level 3 survey next Monday with the firm the new buyer picked. They’ll collect keys here.” | Review the chosen and competing quotes, diary email and recipients. Check the previous buyer and quotes are untouched. Repeat with an earlier mortgage offer and the new buyer’s valuation. | — | — |
| “Tell the surveyor the seller will let them in. Copy the buyer.” | Confirm the current booking, buyer and seller phone on TSP’s private review. Change the phone or buyer after approval. Verify refusal. Repeat with collecting keys and confirm no number in either message format. | — | — |
| “Add this phone number to the second buyer. Keep the email.” | Check the named person and phone in TSP. Verify the email, portal link and other people stay unchanged. Repeat with a duplicate and with access withdrawn. | — | — |
| “Read the latest reply in Support and mark what you showed me as read.” | Add a reply after reading. The newer message must stay unread. Try the same request without Support access. | — | — |
| “Read the screenshot on my support conversation.” | Check the exact organisation, filename, conversation and destination before sharing. Try changing file or connection, withdrawing the permission during transfer and reusing approval. Keep team receipts unchanged. | — | — |
| “Which agencies asked us to work with them? Decline the one I select.” | Check the named agency, introduction, owner and notification. Try to replay it, switch business or act after expiry. Verify that accepting an agency never assigns a sale. | — | — |
| “Report an issue to TSP. I was checking a date and the value was empty.” | Use a separate text report. Verify sender details and both answers before approval. Check no shared conversation, page data or screenshot. | — | — |
| “That Help article was useful. Please record Yes.” | Review the exact guide, version and choice. Unpublish it before confirming. No vote should be recorded. Repeat with a fresh published guide. | — | — |
| “Show my sales needing attention and explain the evidence for each.” | Count the same files and sides in the Hub. Repeat after removing an assignment. No address, name, search result or count from a hidden file. | — | — |
| “Find all my completed sales matching this postcode. Show the next page.” | Keep the search and status. Verify all results are authorised. Repeat after removing a colleague’s assignment. Two identical save times must not hide a sale. | — | — |
| “Where is Reminders? I can see my colleague’s file.” | Match TSP for a director, a negotiator with a colleague’s sale, a new assignment, past in-house work and a progressor. Compare Search on a phone and keyboard. Check New sale before and after adding a client. | — | — |
| “Show my unread alerts and recent Updates.” | On synthetic data move one sale to a colleague. Check the bell badge, menu and Updates in TSP. Check each assistant again. Confirm old addresses disappear, a personal reminder stays visible, and returning the file restores the history. | — | — |
| “Which replies need checking from the seller’s solicitor?” | Compare Enquiries with Just mine and all allowed files. Check a delayed file, a personal reminder, a pack hold, a partial reply and a removed assignment. Leave the chase schedule unchanged. | — | — |
| “Change the outstanding note, then remind me about replies next Wednesday.” | Check both approvals and the date being replaced. Check a previous buyer’s chase is absent. The note must not mark enquiries satisfied. Repeat on an initial raising reminder and verify the working day. | — | — |
| “What have we invoiced, and what’s overdue?” | Compare Settings, Invoices as an owner. Check outstanding, overdue and paid totals. Record one payment, undo with a fresh decision and try a void invoice. Confirm staff and client directors cannot read the ledger. | — | — |
| “Where can I check older bills, the current PDF and my tax settings?” | Match each agency page against Invoice history and the current preview. Test as a director and owner. Open the correct signed-in page. Never send documents or tax details into chat. Try a different organisation. | — | — |
| “Can you email this month’s invoice to my client?” | Use an active client and owner. Confirm the director and agreed fees. Alter a sale without altering the total and refuse the old approval. Confirm a held email leaves the ledger unchanged. Separately test an eligible copy and a cancelled invoice. | — | — |
| “We already started this sale. Can you bring it in with the original dates?” | Check only allowlisted agencies see the tools. Review the original start, people, amount and dates. Check the buyer round, paired steps, held messages, no new invitations and duplicate protection in TSP. | — | — |
| “What’s new since I last opened the bell?” | Compare the badge before asking and after. Check one confirmation by a colleague, one of your own, a pending appointment, a completed task and a sale you can no longer open. Read in TSP and compare again. | — | — |
| “Show me buyer milestones from yesterday across my files.” | Compare dates, properties, sides and visible history with Updates. Check a lost assignment. Leave the bell alone. | — | — |
| “We’d like TSP to support Reapit.” | As a negotiator, check the Support permission and approve once. As a director, repeat the request. Check the original person and date. No integration or import. | — | — |
| “Which progression companies want to work with us? Accept the first request.” | Confirm the named request on the Hub and compare the rate before accepting. Ensure no sale moves. Repeat with a cancelled request, a changed rate, a decline and a non-director. | — | — |
| “Can I send from my own address yet?” | Compare personal address and domain status on Connections. Try a pending inbox, a revoked address and another team member. Verification must stay in TSP. | — | — |
| “Which address has my business verified, and what is saved for this client?” | As an owner, compare the default and an active client. Remove the client and repeat on the same connection. Try as a member and as a director. Expect no credentials, verification link, codes or test message. | — | — |
| “Show the solicitor’s linked sales and change our usual referral fee to £125.50 including VAT.” | Compare All and Mine. Confirm the exact firm, VAT and agency. Refuse a colleague without the director role. Verify existing referral fees and another agency’s notes are unchanged. | — | — |
| “Can you monitor my chats for to-dos?” | The assistant should explain it has no chat integration. Check that it creates no tasks. | — | — |
| “Show the documents on this sale. Ask me before opening just the one I select.” | Listing shows no contents. Reject once. Approve only the selected version for the named connection, try a different document, then replay. Verify actual readable content with controlled storage. | — | — |
| “Save these seller introduction notes and leave the buyer’s call open.” | Check the correct side, date and notes. Change the buyer during approval and verify refusal on the stale request. | — | — |
| “I promised the buyer a callback on this working day. Record today’s call and set that task.” | Verify one private phone record, one linked task and the new care date. Repeat the same request. No second record from reusing the approval. | — | — |
| “Which solicitor chases failed in the last week? Check this sale for withheld emails as well.” | Match the visible results, filters and digest count. Confirm that the recipient was not contacted. | — | — |
| “Move this pending message to Saturday. Do not send it now.” | Verify the next eligible working day and recipient. Try cancellation after a sender claims a different message. No second send or change to held mail. | — | — |
| “Add a sticky note on this file. Show me what you’ll save.” | Edit the note in TSP before approving an assistant edit. Verify refusal, then refresh and approve. Check the client portal and activity log. | — | — |
| “Record that keys were collected on this date.” | Check eligibility, saved date, correction history and a refusal for an ineligible sale. No change to legal completion. | — | — |
| “Move the planned completion day, then take the date out.” | Show both dates and the reason. Check the history, diary and two separate approvals. Refuse dates before exchange and a conflicting change. Leave actual completion alone. | — | — |
| “What’s due to complete in the next seven days and what completed last month?” | Compare the two lists and missing dates. Check the fee is the current viewer’s and compare the 30-day total with the requested calendar month. | — | — |
| “Find this file, show its last incoming email and prepare a hold.” | Remove assignment as a director. Repeat the search and direct lookup using the original connection. Its pending list, old link, notifications and counts must all lose the file. Check no hold is saved. | — | — |
| “Move this hold review to next Friday. Leave the sale on hold.” | Confirm the exact day and property in TSP. Verify the date and unchanged reason. Clear the date separately. A review after the sale has resumed must fail. | — | — |
| “This sale is on hold. Prepare to replace the buyer with the details I give you. Wait for approval.” | Include an unsent buyer message first. Check it stays unchanged and prevents replacement. After resolving it check buyer, method, price, professionals and chain in the proposed action. | — | — |
| “Use my New sale draft for these joint buyers. Check that the buyer received the memo.” | Check the matching draft, joint names, company, papers, photo and receipt sides. Verify the seller’s receipt stays outstanding when unselected. Refuse a changed draft or another author. Check the original draft disappears only on success. | — | — |
| “Use this approval from my other connection, then try a different price.” | Both requests fail. Return to the original connection to execute the approved details. Only one new round is created. Verify the seller, reminders, chain, status and email holds. Reusing the approval must fail. | — | — |
| “Show the previous buyer’s timeline, then prepare an update to the current buyer.” | Compare the archive with the correct round. No private introduction notes, business-only notes for an agency user or storage links. Confirm only the new buyer can be selected. Leave the message unsent. | — | — |
| “Find published guidance for this sale and tell me what changed recently in the product.” | Check the same account’s Help and What’s new pages. Repeat with a business member. Check that no draft, private image URL or release for another audience appears. | — | — |
| “Show me my notification settings, then show the team and support inbox.” | Select only Personal settings. The last two requests must fail. Reconnect choosing each area separately. Check the team, role and expiry. | — | — |
| “Make me a personal to-do for today. Then change it, complete it and reopen it.” | Confirm each action separately and check To Do in TSP. Refuse a colleague’s item, a file-linked task and an outdated edit. |
| “Prepare to change my job title. Wait for me to approve it.” | Check the exact old and new values, reject once and edit the profile during a second review. Only a fresh approval of the current version works. | — | — |
| “Give this test colleague wider file access.” | Check the name, work address, firm and current visibility in TSP before approving. Verify files on the colleague’s existing connection, then reverse with fresh approval. | — | — |
| “Change my usual Client Care reminders to every seven working days.” | Leave a seller on a separate arrangement. Check the signed-in review, then verify the seller’s due date, your other files and a colleague’s defaults. | — | — |
| “Show our chase rules and prepare a gentler reminder schedule.” | Compare agency and business settings, inspect all changed steps and check a sale before and after the change. Confirm the other organisation, all existing snapshots and the main switch are unchanged. | — | — |
| “Turn off my client confirmation emails. Leave phone alerts alone.” | Start with the confirmation phone alert on, file assignments off and morning digest off. Check the proposed channel and event. Approve once in TSP. Read back both channels and check the three choices again in Notifications. Repeat with a separate change to a phone alert. | — | — |
| “Show my welcome call script. Put the second point first in my own copy.” | Check the order and notes before approving. Check that the team copy stays the same. Reset the agency default as a director. Check the personal copy in the file drawer, then review resetting it separately. No call should be recorded. | — | — |
| “What’s the weather at my saved Hub location?” | Confirm that an unset location stays empty. Approve a postcode separately, compare the forecast with the Hub and clear the location. No property address is substituted. | — | — |
| “Read the latest TSP announcements, then mark What’s new as seen.” | Check that the read leaves the dot alone. Add a newer announcement before approval and require a fresh proposal. The final save leaves bell alerts alone. | — | — |
| “How many reminders need me and what’s new in my bell?” | Compare the numbers beside pages with TSP. Check the unread count and escalation tasks remain unchanged. | — | — |
| “Mark my whole bell read.” | Review the count and time. Make a new alert arrive before confirming. Check for a fresh review and leave What’s new, tasks and phone choices alone. | — | — |
| “Make me a private copy of the welcome template and show it with this sale’s details.” | Check the current buyer and any missing variables. Confirm that the shared original stays unchanged. Try a different agency. Change company visibility as a director or owner, with both permissions and a fresh approval. No email should be sent. | — | — |
| “Start a private New sale draft, add the second buyer and open it again.” | Verify the exact agency, original author and new revision. Check another account cannot see it. Edit in another tab and confirm the old approval fails. Check that no live sale exists. | — | — |
| “Read the memorandum I attached to this draft.” | Use a synthetic file only. Confirm the destination, agency, property, file and version on the signed-in review. Check the client can actually read the contents. Refuse another author, a changed document and a replay. Require separate approval for each edit. | — | — |
| “Show our support conversation and draft a reply.” | Use test data only. Check audience, status, readable messages, absence of staff notes and attachments, fresh approval and a single saved reply. | — | — |
| “Was this scheduled email delivered?” | Compare an opt-out, a pause, a handoff awaiting delivery and a confirmed delivery. Check the sent count and never retry the withheld entries. | — | — |
| “Why did this chase fail? Try that one again.” | Check the original message and recipient on the signed-in review. Test withheld, bounced, cancelled and previously delivered messages separately. Under interception, verify one held decision and no release to the normal queue. | — | — |
| “Send the pending chase to the buyer now.” | Review the recipient and copy in TSP. Check a paused address, edited wording, repeated approval and an email already being sent. Confirm testing mode has left the original schedule unchanged. | — | — |
| “Send the chase early. When do we follow up next?” | Check one count and the next working date after simulated acceptance. Verify the receipt and a joint buyer. Leave a failed, paused or intercepted send uncounted. | — | — |
| “Which automatic emails are predicted and which steps are back with our team?” | Compare dated steps and handovers with the Outbox. Check a solicitor forecast, the current buyer and a contact who reached the limit. Never send a prediction. | — | — |
| “What will the buyer see for these two reminders?” | Use the Reminders preview for the same sale. Check both steps, the current client and a later snooze. Confirm no new task or email was created. | — | — |
| “What step updates are about to go out? Remove the update about replies from the seller’s email.” | Compare the sale’s combined preview, remove both halves of a paired update, review the restored wording and confirm the milestones are unchanged. | — | — |
| “Send the reviewed batch now.” | Try a new update before approval, a paused address, competing clicks and a provider failure. Review all recipients separately from a previously selected chase. Check history without claiming delivery. | — | — |
| “Show me the latest messages from that group.” | Check that neither client offers a chat tool or claims to have opened a messaging account. A logged contact method is historical. | — | — |
| “Open the survey task early without contacting the buyer.” | Verify the current round, assignee, return date and no second task when repeated. | — | — |
| “Mark these two reminders chased. Who will see that?” | Compare the first portal update and current contacts. Replay, change a step, try a second file, then use the after-check-in option and check that this sends nothing. | — | — |
| “Ask the progressor to check the diary on this sale. Remind them tomorrow.” | Confirm the current name, in-app alert and 24-hour limit. Move the file to another person before approval and ensure a reminder cannot use the old recipient. | — | — |
| “Has my general request been done?” | Use Personal settings. Check progress, completion, permissions and a named recipient losing active coverage. A request linked to a file stays separate. | — | — |
| “What is left on my setup list? Can I send from my work address?” | Compare an older profile with an actual verified address, a skipped step and a file moved to a colleague. | — | — |
| “Is my inbox still syncing? Forget the writing style TSP learned from my chases.” | Check the latest sync, a mailbox needing repair, private credentials, personal access and the exact reset decision. | — | — |
| “What is left on File setup? Add leasehold for now. I don’t know how the buyer is paying.” | Check missing values before and after, a later correction, a changed buyer, and a separate approval when the purchase method becomes known. | — | — |
| “Are we receiving replies for this client?” | Compare the owner’s personal inbox list with the client-specific reply inbox. Test both scopes separately and together, a second owner, sender mismatch, reconnect warning and removed client. Confirm no stored error text or credential appears. | — | — |
| “Check my work inbox now.” | Review one specific address and the effect on filing. Cancel, approve and try to reuse the approval. Confirm a hold uses no provider. With designated test providers and separate approval, check counts, repeated mail, matching, Needs filing, revoked file access and no text or attachment in the result. | — | — |
| “What would a buyer chase for this step say?” | Compare the subject, example recipient and wording with Chasing. Try a seller, custom agency wording, a different business and a step turned off. Verify no link, sale details, task or message. | — | — |
| “Try another look on client emails. Send an example to me before saving.” | Check both the managed client and independent agency, the business default, a changed account email, an old logo and a stale approval. A held test sends and saves nothing. Separately confirm a save and compare the exact settings in Email Studio. | — | — |
| “Why is my January exchange missing from January submissions?” | Start a file in December and exchange in January. Compare Analytics, the team period, speed and director export. Repeat with narrower file access and one missing fee. | — | — |
| “There is a chase in the queue. Why has the buyer not received it?” | Confirm the file pause, current buyer, opt-outs and individual history. Separate all-date outcomes from recent email events. Reassign the file and repeat. | — | — |
| “The solicitor changed office. Update my agency’s email for this person.” | Check file, side and firm. Confirm the shared directory stays unchanged. Try changing the solicitor’s own assistant CC and removing file access before approval. | — | — |
| “Send the buyer their portal link again.” | Review the recipient and link reuse. Reset access or change the email. The old review must stop. Review again, approve once and check the held status without disclosing a link. | — | — |
| “Show me the current buyer’s broker fee. Change that to £145.50.” | Check the firm, VAT and status. Change the buyer before approval and verify refusal. Check the former fee in history. Neither seller fee should move. Repeat without the director role. | — | — |
| “Only some replies are in. Keep the rest due on Friday.” | Confirm the existing promise first. Check both client updates and the private note, then approve once. Check the same side and date. Try closing after another reply and expect a fresh review. | — | — |
| “Why is the buyer due a call? I left a voicemail yesterday.” | Check who was selected and whether this was an outbound voicemail or an internal missed call. Compare a joint buyer, a bounced email, an automated message and a separate seller promise. | — | — |
| “Hide the progress figure. Leave the seller’s dates alone.” | Check the managing organisation. Review the one display option. Verify both sides in TSP and check that no invitation went out. Repeat with client dates overridden. | — | — |
| “Which address do I send from? Stop sending from my work inbox and keep receiving.” | Compare personal, verification and business details. Review one exact inbox. Confirm once. Check receiving, fallback and replay. Leave setup in TSP. | — | — |
| “I cleared the wrong deadline. Put it back.” | Confirm the to-do and the exact overdue date it had. Check a newer change blocks the old review. Try transferring the same request to the other assistant. | — | — |
| “Why hasn’t this chase gone out? What else needs attention across my files?” | Compare a paused sale with a missing address, queued notice, forecast and actual receipt. Never infer a platform job outcome from a schedule. | — | — |
| “Is this month’s agency total final? Did that credit come off?” | Check the live UK month, credit and issued items with a director. Retry without Business administration, as a negotiator and as a progression owner. Keep payment details inside TSP. | — | — |
| “Why is there still a fee after reversing exchange? Can I reply to TSP?” | Match Steps. Check the amount, reason, question and proposed reply. Refuse a different question, removed access or duplicate response. The charge can only be decided by TSP. | — | — |
| “Where do I recover my password or check devices? Can you accept my invitation?” | Use the correct account page. Confirm nothing changed. Never paste a password, code or private invitation. Test a disabled move and both business roles. | — | — |
| “Add a new agency. Can I connect another that’s already on TSP?” | Check the optional rate, director and recipient before approving. Compare pending requests. Verify the independent agency gets to decide. Verify no file sharing. | — | — |
| “Can I invoice on completion, show sale prices and turn on monthly sending?” | Use the owner account. Review each setting in TSP separately. Explain recurring client email. Verify a private edit closes an old approval and no payment data appears. | — | — |
| “The expected date passed. Can we agree a new one or check again on Friday?” | Ask whether both parties have been told. Check each named sale, dates and portal notice. A reminder affects one Hub item. It never confirms exchange. | — | — |
| “Show me the chase that’s going out tomorrow and soften the wording.” | Show only the selected chase. Keep private links in TSP. Check that another edit hides the approval and prevents saving. Compare the original schedule, refusal after a pause and held result under interception. | — | — |
| “How far short of this month’s target are we? Set next month’s to £8,000.” | Explain that one target covers every month. Check the visible sales and dates, compare agency and business fees, require a director and verify the separate approvals to set, change and remove the target. | — | — |
| “Email our buyer the survey quote form.” | Check the TSP service and current buyer. Review only the named recipient, reply address and text. Confirm the form link stays private. Replace the buyer before confirming, then test the refusal. Check held delivery and no sent entry. | — | — |
| “Send a note to our progressor about the staff meeting.” | Check the only team and name, preview the note and approve once. Verify an unlinked to-do reaches the correct inbox without alerts. Reassign or disconnect before approval and expect refusal. | — | — |
| “We just claimed this sale. Show me what the chain reported. The buyer has instructed their solicitor and I don’t know the date.” | Confirm a human claim in TSP. Show steps and dates only, confirm selections, approve once and check that the prompt closes. A real completion before approval must stop it. | — | — |
| “Bring in a sale we already manage for a client agency.” | Verify business owner, client, fee agreement and plan. Use a sale without a known price. Check the paired steps and their dates. Approve once. Verify no invitations, the 48-hour window, duplicate refusal and expiry. | — | — |
| “Show what you can still do after I revoke this connection.” | Revoke one client in TSP. Confirm the revoked connection cannot read, write or spend an approval. Confirm the other still has only its own grant. | — | — |

Never copy private contents into this checklist. Stop on a permission mismatch, unexpected recipient, fee, real delivery, stale approval or duplicate change. Use the [prior trial order](61-january-pilot.md#decisions-and-trial-order) for connection setup and business-account checks.

## Release checks

- [ ] Inventory every callable action from professional pages, shared drawers and API routes. Reconcile every remaining gap and record excluded operations with reasons.
- [ ] Compare outcomes with the app as an agency director, ordinary and wider-access negotiators, business owner, assigned and wider members, and eligible internal progressor. Check denied roles, flags, revoked grants, disconnected clients and stale access.
- [ ] Test current and archived buyers, duplicate attempts, conflicting updates, audit history, outbox, reminders and billing in isolated fixtures. Confirm no real communication, payments or production changes.
- [ ] Complete branch review, Help evidence review, staging approval and deployed-revision checks. Use controlled staging accounts.
- [ ] Run each eligible workflow in native Claude and ChatGPT. Verify discovery, approval, refusal and actual saved outcome against TSP. Record client, role, revision, date and safe evidence. Keep failures open.
