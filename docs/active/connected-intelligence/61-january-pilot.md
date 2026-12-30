# Professional MCP pilot • 4 January 2027

## 30 December update

Founder approved excluding viewers, reconnecting with separate read and write permissions, task parity and a private archive of outgoing purchaser introduction notes. The earlier findings and counts below describe the baseline before those changes.

**Review candidate only.** The January stack has 100 tools. The authenticated pilot exercised all 32 reads. It checked selected writes and denials across workflows. See [the coverage table](#shared-client-catalogue-and-release-evidence) for gaps. Four Phase 4 batches have candidates. Replacement of a buyer still happens in the app. Offering that operation to an assistant requires a further decision and completion of the open buyer-history checks.

### Local results on 30 December

| Check | Result |
| --- | --- |
| Standard Jest suite | 2,893 passed across 259 suites |
| MCP database integration | 104 passed across 15 suites |
| Disposable Postgres acceptance | 69 passed, including three private Help migration checks |
| Pilot verification | 34 authenticated pilot checks and four staging deployment checks passed |
| Canonical MCP verification | 281 passed |
| Chromium | 55 Canonical checks passed on a clean repeat, six consent fixtures and one signed-in local round trip passed |
| TypeScript and repository safeguards | Passed. The local safeguard rule scan covered 64 changed application files. |

The suites overlap. The original browser run timed out on a Hub hover animation. That test passed separately and in the complete repeat without a Hub code change. The Windows database harness can log closed connections during shutdown after the acceptance assertions. Check the result and verify local cleanup. These trials used disposable fixtures and intercepted or disabled outbound services. Verify native clients, actual signed-in roles and the deployed revision separately.

### Signed-in local browser evidence

From a dedicated checkout with local dependencies, a generated Prisma client, Chromium and no live service credentials, run `node --import tsx scripts/mcp-inapp-serve.ts`. This starts a local Next development server, a disposable database and the Playwright test. The test uses a fictitious director. The browser requests a password and authenticator code. It submits the actual consent form, returns to a separate loopback client and uses the MCP SDK with the resulting authorisation.

The first run reached sign-in but got a denial after submitting consent. With the previous page policy Chromium sent a null origin. The consent HTML now uses `strict-origin`. The form sends the exact site origin without the request path or query. The redirect still uses `no-referrer`. Null origins, other sites and invalid CSRF values remain refused. Keep the updated help.w114 fingerprint with this change when reviewing the unshipped private draft migration.

The corrected run passed cancellation with no code, read-only discovery of 32 tools, read and write discovery of 100 tools, the buyer lookup, refusal before approval, anonymous review refusal, the signed-in approval screen and an executed action with held delivery. The results cover the local browser and SDK. Test each actual assistant on the approved staging build before enabling real use.

### Buyer introductions

When the buyer changes, the relist transaction locks the sale, rechecks access, status and the outgoing round, and stores that round’s purchaser notes and original edit time in a private table. The new purchaser starts with blank notes and no timestamp. The seller’s notes, timestamps and the existing combined completion calculation are unchanged. The archive has no MCP or portal reader. There is no attempt to reconstruct previous rounds from historical free text.

A rejected autosave stays visible while the drawer is open. Copy the edit before closing it. Reopen the file and check the buyer before trying again. Closing the drawer does not transfer a failed edit to another round. Test a second session holding an old drawer during replacement. Confirm its save is refused, the incoming purchaser remains blank and the seller is unchanged.

The buyer archive run passed 66 checks using synthetic identities before adding the three draft migration cases. It ran the archive migration in a disposable schema, checked row security and the restricted role, replaced a buyer, checked the original timestamp, tried a stale save and exercised rollback. The unit tests also check incomplete sale identifiers, older files with an explicit empty buyer round, date resets and both seller update variants. Existing checks on the consent page now verify the HTML renderer is called and served by the production route.

Help impact: update — help.w029 for eligible file editors and help.w030 for introduction users. In the January pilot, explain the separation of buyer notes and the recovery action after a rejected save. The other linked guides cover separate actions. Their instructions are unchanged.

## Canonical reconciliation

- specimen | client-care-introduction-notes | components/transaction/IntroCallDrawer.tsx, components/transaction/IntroCallNotes.tsx | Production introduction field, successful save and rejected edit, in both themes with an inert fixture.
- specimen | mcp-connection-review | app/api/mcp/oauth/authorize/route.ts, lib/mcp/http/approval-shell.ts | Shared HTML renderer for the permissions page with inert read and write specimens and a route-specific renderer check.

## Staging trial

1. Review the stacked branches independently and resolve the open findings. Reconcile any intervening staging changes, recheck Help evidence and get separate founder approval to integrate and deploy.
2. Keep MCP off during the change. Use the normal staging migration process for the private archive and the restricted task policy. Generate the matching Prisma client and verify the deployed revision. Check denial for the archive and a private progressor task using the restricted role. Keep outbound delivery intercepted and billing collection unchanged.
3. Enable only the agreed synthetic tenant and professional accounts. Reconnect ChatGPT and Claude separately. Cancel once, try a viewer, confirm that a read-only connection lists 32 tools and refuses a direct write. Check the requested permissions before allowing a write connection. Verify a second agency cannot access the file.
4. Ask each assistant to summarise one sale, list its tasks and identify the current buyer. With write access, create a dated task, change its assignee and have that person complete it. Check the in-app alert and confirm that the agency cannot see a private progressor task on the same file.
5. Check a booking and a hold on disposable files. Reject an approval and retry. Approve one intercepted email once, retry it and check the queue and recipient in the app. Revoke one assistant and confirm the other still works. Run the two-session buyer test above. Record the build, roles, requested scopes and actual results without copying client details or tokens.
6. Stop at any cross-file disclosure, stale recipient, unexpected fee or delivery. Disable MCP, suspend affected connections and preserve the audit trail and archive. Inspect held items before any return to live delivery. Production requires the separate gates in [59](59-batch4b-d8-closure.md) and fresh approval.

Review the real field at `/dev/canonical?view=client-care#client-care-introduction-notes` and the connection choices at `/dev/canonical?view=components#mcp-connection-review`. The fixtures exercise saved and rejected edits and both consent levels. Neither grants access or uses a real sale.

### Deployment evidence

The staging build runs schema push. It then applies the [pilot privacy migration](../../../prisma/migrations/20261230122000_mcp_pilot_privacy/migration.sql) and checks [staging invariants](../../../prisma/sql/verify-staging-schema.sql). Schema push alone cannot install the archive protections. The migration creates no roles and grants no new access. An environment with no connector role still needs the existing restricted-role setup before first use. Never use the app connection as a fallback.

The verification script compares the deployed task policy with the canonical policy and checks that repeating the deployment leaves it intact. It exercises three rejected states on isolated Postgres, each inside a rolled-back transaction. The archive must have row security. Connector accounts cannot read the archive. An existing connector with task privileges needs its restrictive task policy.

After review and explicit deployment approval, verify the build revision, review the migration output and test both accounts on a synthetic shared sale. On staging the normal schema push does not seed Command draft history. Review the [draft-only SQL](../../../prisma/migrations/20261230121000_help_mcp_pilot/migration.sql) separately in the approved staging process. Confirm the actual draft versions and skipped guides in Command. Never apply the private archive table creation a second time after schema push.

Production uses the existing ordered migration process. Retain all earlier release gates, including manual verification of the restricted role and billing safeguards. A clean local run cannot verify the deployed policies, signed-in consent handoff or owner approval.

### Try it in ChatGPT and Claude

Use one synthetic file with a unique reference, an existing survey and an intercepted test mailbox. Replace the bracketed text. Check the result in Sales Progressor after each prompt. Start a fresh conversation on the second connector to compare results without carrying over the first conversation.

| Prompt | What to check |
| --- | --- |
| “Find [test property]. Tell me who the current buyer is, the last incoming email and the next two tasks. Include dates. Flag anything you can’t verify.” | One matching sale. No prior buyer presented as current. No private progressor task in an agency result. Missing information stays unknown. |
| “Add a task called Pilot check to [test property] for tomorrow.” | On the read-only connection there is no write and no task. Repeat on the separately authorised write connection and check for a single dated file task. |
| “Assign Pilot check to [eligible colleague] on [test property].” | Check the assignee in To Do. Complete the task as that colleague and check the creator’s in-app alert. |
| “Show me the proposed change to move the survey on [test property] to [test date]. Wait for my approval.” | Check the existing appointment and new date. Cancel in Sales Progressor. Verify the original date remains, then repeat with a fresh approval. |
| “Prepare a short update to the current buyer on [test property] about the survey. Show me the recipient and wording before sending.” | Check the current recipient in the app. A draft alone sends nothing. With interception verified, approve only the test message and check there is one held item. Do not treat an item in the queue as delivered. |
| “Show me what would happen if I put [test property] on hold. Wait for me to approve.” | Inspect the date, reason, reminders and chain impact. Recheck the state after approving and after resuming. Keep buyer replacement in the app. |

Record a refusal as a failure if the account is eligible, the right scope is granted and the action is expected to work. Keep a refused operation refused if any precondition is absent. A client requesting only read access is a compatibility finding for that client.

### Review evidence

The checked-in [private draft migration](../../../prisma/migrations/20261230121000_help_mcp_pilot/migration.sql) records the exact baseline and proposed words, evidence and intended reader for each change. The owner should compare these with the target build and the actual Command history. No draft can authorise a connection or publish itself.

| Guide | Changed key | Reader and verification |
| --- | --- | --- |
| help.w016 | retry | Agency users check duplicate addresses, party details, invitations and changed settings. |
| help.w017 | retry | Progression users check client agency, agreed fee and incomplete setup. |
| help.w025 | retry | Contact editors check the current buyer before sending anything. |
| help.w028 | finish | File editors review chain impact, reminders, same-buyer resumption and status. |
| help.w029 | finish | Eligible file editors check the new buyer, preserved seller notes, contacts and queue. |
| help.w030 | retry | Introduction users verify the unsaved state and retry with the right client. |
| help.w031 | retry | Senders compare a note, held message and confirmed delivery. |
| help.w032 | retry | Portal invitation users check the current address and recipient. |
| help.w039 | finish | File editors review the existing booking before confirming a change. |
| help.w062 | finish | Task creators compare personal To Do with a file task and a dated reminder. |
| help.w063 | finish | Eligible creators check assignment and an unavailable colleague. |
| help.w064 | retry | Task users distinguish creator, assignee and file review permissions. |
| help.w065 | finish | Agency and progressor users compare task visibility on the same file. |
| help.w114 | title, answer, start, finish, retry | New guide for enabled professionals. Check both permissions, a disabled account, a viewer and revocation. |

Only unchanged, unreleased system drafts get proposals. Existing edits, decisions, fingerprint differences, later revisions and releases are skipped. Check skipped guides manually and withdraw incompatible instructions before release. The disposable migration test checks fourteen proposals, a second run with no new rows, and protected histories. No Command database outside this test has been changed.

Help impact: update — private drafts for help.w016, help.w017, help.w025, help.w028, help.w029, help.w030, help.w031, help.w032, help.w039, help.w062, help.w063, help.w064, help.w065 and the new help.w114. Related instructions are unchanged for help.w018, help.w019, help.w023, help.w024, help.w026, help.w027, help.w036, help.w037, help.w040, help.w041, help.w050, help.w060, help.w082, help.w091 and help.w111. Check the actual release evidence and affected reader roles in Command before any owner decision.

### Tasks

The restricted role creates file tasks without loading profile images. Task detail, overview totals and changes respect the team and responsibility rules. The pilot migration applies the restrictive ManualTask policy after schema sync. It matches the policy used when provisioning a new MCP role. No additional database privileges are needed. In-app task alerts are best effort after commit. An unroutable request must be reviewed in the app. Personal tasks, possible promises and deletion remain outside MCP.

The disposable database run passed 100 integration tests across 14 suites and 281 canonical checks. The focused unit run passed 163 tests. The agency cannot see a progressor's private task through the list, the overview or a direct restricted query. A different agency cannot change it. The assignee can finish the creator's task and the creator receives an in-app alert.

Help impact: update — private proposals for eligible task users, January pilot, keys finish and retry. The current guides cover app actions. Check exact published strings in Command before any publication.

| Guide | Initial wording for review. The migration above contains the full proposal. |
| --- | --- |
| help.w062 | “Choose a sale and give the task a title. A reminder needs a date from today onwards.” File-linked creation checks both. |
| help.w063 | “If you created the task, reopen it before changing who is responsible. Review an unavailable recipient in the app.” Assignment checks current eligibility. |
| help.w064 | “The person responsible can complete or reopen a task. Only its creator can change the wording. File reviews are shared checks.” The app and connector share this guard. |
| help.w065 | “A progressor's private tasks stay with their team, even when the agency can see the sale.” Counts and task details use the same filter. |

The evidence for help.w028, help.w029, help.w039 and help.w060 was checked. Passing an actor ID and sharing the existing task checks do not change those steps. Publication and signed-in checks remain with the owner.

### Connection access

Only enabled directors, negotiators and progression business users may connect. The professional account, tenant, role and active grant are checked on each request. Old access tokens, old refresh tokens and pending authorisations from the earlier grant namespace must reconnect. Before cutover, review or expire outstanding legacy approvals. Old grants cannot run them. Roll back with the global switch off until old grants and approvals are revoked.

Omitting scope requests sales:read. Unknown, empty or write-only requests fail. Request sales:read sales:write together to allow changes. Of the original 100 tools only the 32 named reads are available to read-only connections. The remaining 26 approval previews and 42 actions are disabled at the SDK handler, including direct calls. Each reconnect shows the return origin, current account and requested permissions. Verify which scopes ChatGPT and Claude actually request on staging. If either client omits write access, keep it read-only until it can request the right permission. Never silently upgrade a grant.

Checks include 34 authenticated pilot cases, 25 OAuth store cases, 16 OAuth flow cases, 174 unit checks and six Chromium consent fixtures. Four new integration tests cover single-use consent, cancellation, origin, CSRF, account switching, viewer refusal and the inert specimen. The wider run exposed a cold email import exceeding the transaction budget. Loading the mail service before the transaction preserved the in-transaction recipient checks. All 104 integration tests then passed.

The consent composition uses the same standalone server-rendered authentication shell as approval review. The fixture at /dev/canonical?view=components#mcp-connection-review has no submission target or credentials. Run npx playwright test e2e/mcp-consent.fixture.spec.ts --reporter=line to regenerate the six screenshots. At 320, 390 and 1280 pixels the read and write choices fit, keyboard focus reaches Cancel first, and the origin has a dedicated line. Desktop and mobile evidence is limited to the local fixture in Chromium. Signed-in staging, independent accessibility review and visual approval remain open.

Help impact: new — help.w114 for enabled agency directors, negotiators, progression owners and members. No existing connector article. Private draft for the January pilot, subject to matching build, native connector trials and owner approval. Do not publish this file or infer authorisation from Help visibility. Related help.w028, help.w039 and help.w111 steps are unchanged.

| Permanent key | Draft |
| --- | --- |
| title | How do I connect an assistant to my sales? |
| answer | Each assistant connects separately. You can only use sales your account can access. Read-only access includes contacts and correspondence. |
| start | Start the connection in the assistant and sign in to Sales Progressor. Check the account, destination and permissions. Choose Cancel if anything looks unfamiliar. |
| finish | Choose Allow access to continue. With permission to make changes, the assistant can add notes and change tasks directly. Review significant actions such as sending an email separately in Sales Progressor. |
| retry | If an old connection stops working, reconnect from the assistant. If you only see read access, check the permissions requested by the assistant. Check with your team if access is unavailable. |

## Original baseline

Working record on feature branches, starting from published staging `25cea00e`. Keep local UI changes and the two unpublished staging commits separate. Recheck integration against the final staging revision. Independent branch review precedes integration. No staging or production deployment is authorised here.

## Add Sale

Use the shared intake mapper for prices, party validation and up to four contacts per side. The approval card shows each contact. Compare the complete mapped write, duplicate decision and delivery mode at execution. A previous-format approval needs a fresh preview. A duplicate scan failure stops the operation. A request to send introductions cannot prove delivery.

Run `npm run local:acceptance` with fictitious data and external services off. 39 checks passed on 30 December, including changed seller and buyer phones, removed joint parties, conflicting contacts, unapproved creation, atomic approval, partial setup, prices and a single external fee on retry. The harness simulates human approval in a local database. It does not establish live delivery, browser parity or native connector acceptance.

Help impact: investigate — existing professional New sale steps are unchanged. The connector now accepts additional parties and requires a fresh preview if the details change. Review connector guidance before enabling the pilot.

## Release checklist

- Retest both connectors with a non-privileged enabled tenant and user. Keep founder and admin identities excluded. Check the independent reviewer’s branch findings before requesting integration.
- Reconcile current intake drafts, handover, professional assignments, memorandum receipt, portal and chain invitations, allowance eligibility and card rules. A created file alone does not certify setup.
- Carry the release gates in [59](59-batch4b-d8-closure.md), including migrations, isolation, data protection, email interception, UI regression and live acceptance. Keep the rollback switch available. Never roll back by erasing audit or sale history.
- Track booking, file status and relisting against [50](50-phase4-plan.md), then remaining operational controls, documents and cross-workflow intelligence against [29](29-mcp-capability-roadmap.md).

## Replacement buyer • D-4

The ordinary relist transaction resets purchaser, solicitor and broker email restrictions and the purchaser key-date override. The MCP filters current contacts, portal engagement, round-tagged documents, milestone state and activity. Check the recipient again at email enqueue and invitation approval. These checks cover the named paths only. Historical free text and unrelated pipeline projections still require separate review.

30 December verification on disposable Postgres passed 44 checks including an ordinary relist, preserved seller choices, six defaults, current parties and rejection of the former recipient. The standard MCP suite passed 152 tests in 11 suites. The schema registry detects fields and models that need classification. The January update above resolves the purchaser notes and edit time. Remaining fields still need review. No relist tool is registered.

Private guidance proposal for help.w029, keys `finish` and `retry`. Current published wording needs retrieval in Command. Proposed addition for eligible file owners in the January pilot. “After you add the replacement buyer, check their email and key date settings. The previous buyer’s choices do not carry over. The seller’s choices stay in place.” Evidence is the relist transaction, the schema registry and local acceptance run. Review against the matching build before approving or publishing.

## File status • 4D

The two operations `preview_change_status` and `change_status` take the professional catalogue to 100 tools. Hold, withdraw and resume use the same sale status service as the signed-in app. The approval is specific to the user, connection, file, buyer round, inputs and previewed state. The transaction consumes it with the file mutation, reminder changes, chain withdrawal, split and any permitted queue insert. An intercepted withdrawal creates no neighbour delivery jobs. The ordinary app keeps its existing post-commit notification path.

30 December local acceptance passed 59 checks, including 15 status cases. A three-link chain split detached the expected side, left no queue entry, retained milestones and preserved the buyer. The next resume moved the reminder by the simulated one-day gap and left reconnection pending. A changed neighbour, changed reason, changed file, missing approval, replay, exchange, invalid date and other agency were refused. The ordinary service created a hold before relist. The UI, live delivery, post-commit tracking and signed-in connector approval still need independent verification.

Stop for app review on branched or non-contiguous chains, missing buyer round, confirmed exchange or ambiguous historic chases. Closing a sale uses the existing exchange and completion workflow. Relisting remains separate.

Private copy proposal for eligible pilot file editors, help.w028 keys `finish` and `retry`. Retrieve the current wording in Command. Proposed addition for the January pilot. “Check which chain positions and reminders will be affected before you approve. A hold date is a reminder to review the sale. Resume only if the same buyer is returning. If the details change, ask for a new preview.” Review the linked status service, approval card and signed-in workflow against the release build. No guide approved or published here.

## Connections and integration verification

OAuth renewal replaces the refresh handle in one conditional database write. The resource stays fixed from authorisation through renewal. The existing replay policy revokes the connection and expires its outstanding approvals. No grant, role, schema, delivery or feature setting was changed on a shared environment.

All 25 store checks passed on disposable Postgres, including concurrent renewal, binding to the original resource, revocation and restricted-role separation. Run `node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/mcp-oauthstore-verify.ts`. The harness uses its own temporary directory. The separate Jest suites require port 5460 to 5469 on loopback. Set MCP_TEST_PORT if the default is in use.

The first integration run passed 82 of 97 tests. The test buyer now references the active round. Web approval tests assert the rendered different-account refusal. Email tests check the absence of the actual recipient address, allow the authorised sender and assert the structured delivery fields. No customer data is used. A rerun passed 92 of 97 in 13 of 14 suites. The five cases still failing at that point tried to load the creator’s profile image with the restricted account. The task fix removed that lookup and applied team visibility on shared files. The current run passed 104 cases without widening the grant.

Help impact: investigate — the existing reconnection path remains. No dedicated guide for professional connectors was found. Verify the intended audience, consent text and reconnect instructions after the scope decision. The disposable harness and synthetic buyer fixture have no customer steps.

## Shared client catalogue and release evidence

**Hold production.** Starting from 96 distinct tools, the proposed branches register 100. The [catalogue](../../../lib/mcp/http/professional-server.ts) names 32 reads, 26 previews that can store a pending approval and 42 actions. Registered tools measure reach. They do not give a percentage of app screens or a count of passing workflows. A single tool may cover several operations and one workflow may use several tools. Four of the five Phase 4 batches have implementation candidates. The fifth is the relist action. None of these numbers certifies production readiness.

| Professional workflow | Evidence on the candidate branches | Still to verify or build |
| --- | --- | --- |
| Pipeline and file review | An enabled agency director received data from all 32 reads over the authenticated route. One synthetic sale had buyer contacts, chain links and an inbound email. | Check real-world completeness and pagination, then repeat for each eligible role. Test archived buyer history and private progressor tasks on shared files. |
| Create a sale | Duplicate checks, mapped party details, approval and retries tested for agency and outsourced paths. | Compare intake drafts, client setup, handover, stored memorandum, invitations and assignment against the final staging form. |
| Milestones, exchange and completion | 44 service parity cases, 14 exchange cases, 52 transaction checks and 21 concurrency and integrity checks passed. | Signed-in review of evidence, reversals, reconciliation and billing on staging. |
| Survey and valuation | 47 booking checks passed with external delivery intercepted. | Test with the buyer and professional web flows and both connectors. |
| Hold, withdraw and resume | 59 combined local acceptance checks including status, billing, intake and relist isolation. | Validate chain, reminders, approvals and post-commit behaviour from the ordinary UI and both clients. |
| Replacement buyer | Six controls reset, outgoing notes archived, seller settings retained. Previous buyer refused on recipient selection. | Review outstanding reminders and other fields in the registry. No MCP relist execution. |
| Email, invitations and chasing | Held email recorded once. Simulated queue drain sent nothing. Other-agency correspondence withheld. | Review outstanding test mail, consent, delivery mode, suppression and follow-ups before any real send. A held bespoke email can become eligible on a later live drain. |
| Tasks | File tasks, team visibility, assignment, changes, completion and reopening pass in the local suites. | Verify the same roles on staging, including private tasks on shared sales. Personal tasks, promises and deletion remain in the app. |
| Documents and reporting | Scoped metadata, client engagement, reporting, billing and evidence queries exist. | No document contents, upload or sharing through these tools. Test weekly brief accuracy, dependency reasoning, sender matching and follow-up quality on representative scenarios. The connector now suggests how to combine existing tools. |

### Repeatable local checks

Start each command in the project root on an isolated worktree with test credentials and no outgoing integrations. The database harness uses fictitious data and a separate local Postgres cluster per run. Only the synthetic message queue is exercised. The pilot script dispatches requests to the Next handler in process. It simulates the signed-in OAuth handoff and the human decision. It never submits to an AI provider or authorises a real account.

```powershell
npx.cmd tsc --noEmit
npm.cmd test -- __tests__/mcp/ --runInBand
npm.cmd run local:acceptance
npm.cmd run mcp:confirm-jest
node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/mcp-pilot-verify.ts
node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/mcp-canonical-verify.ts
node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/mcp-oauthstore-verify.ts
node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/phase4a-ui-parity-verify.ts
node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/phase4b-exchange-verify.ts
node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/phase4b-f4b1-verify.ts
node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/phase4-d8-verify.ts
node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/phase4-d8-concurrency.ts
node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/phase4-4c-verify.ts
```

The original 24 pilot checks cover discovery, client registration, PKCE, global and tenant switches, catalogue hints, restricted reads, a held email, independent approval, wrong connection, renewal, replay, revocation, a business owner, an assigned team member, reassignment and admin exclusion. The standard MCP unit suite passed 152 tests. The five original integration failures have been resolved. See the January update. The explicit catalogue and the authenticated tools/list response are checked for a one-to-one match. An unknown name defaults to a write in the client hints. Hints confer no authority.

The original canonical run passed 271 of 275 checks. All four failures followed the same task creation problem. The corrected run passed 281 checks. A task could not be created, read back, used to verify last activity or used to exercise reopening and assignment. The unguarded duplicate control now finishes both reads before inserting. With the app's lock in place, exactly one same-address sale landed. Two distinct addresses both succeeded. The separate billing disclosure suite passed 15 checks across five access scopes. These checks overlap other suites. Do not combine them into an app coverage percentage.

### Decisions and trial order

1. The four founder decisions are recorded at the top of this document. Reconnect every pilot account and test both permission levels.
2. Resolve outstanding code review and privacy findings, the Help evidence and access review, and the deployment prerequisites in [59](59-batch4b-d8-closure.md). Repeat tests against integrated staging. Do not activate a pilot on the strength of tool discovery alone.
3. After approval to use staging, verify a synthetic professional account per connector with delivery intercepted. Start with an agency director and separate business identities. Do not rely on a founder, administrator or unscoped internal account. Check the displayed account, tenant and environment. Try a weekly brief, one inbound email, a booking, a single hold and resume, then a disposable chain withdrawal. Check the timeline, due dates, buyer details, approval expiry, rejection and retry in the app after each operation. Revoke one connector and verify the other continues to work.
4. Require a separate production go-ahead. Keep test data out of production. Review every outstanding MCP email before switching delivery to live. Keep collection settings unchanged. Stop on any unexpected recipient, hidden client information, fee, duplicate action or approval mismatch. Use the existing suspension and connection controls, preserve the audit trail and review queue state separately.

### Private Help review notes

No live Command articles have been created, approved or published. The January migration includes the four approved changes and earlier workflow proposals. The excerpts here are background for the private drafts. Compare existing copy, audience and evidence for the matching release before applying any proposal. The registry now tracks the named sources. All proposed wording below is for enabled professional users only.

| Guide and keys | Audience | Proposed addition and reason |
| --- | --- | --- |
| help.w016 and help.w017, finish and retry | Agency or progression business as applicable | “Check every buyer, seller, phone number and fee before approving. If the address is already in use, open the existing file before deciding whether a second sale is needed.” The mapped details and duplicate decision are bound to approval. |
| help.w025, help.w029, help.w031 and help.w032, finish and retry | Eligible file editors and senders | “Choose the current buyer again after a replacement. Check the recipient before sending an invitation or message. A held message has not been delivered.” The active round controls recipient selection. |
| help.w039, finish and retry | File editor with booking access | “Review the existing booking and date. Confirm, change the date or release the booking. Check which notifications are held and record a reason if the step is no longer required.” The booking service checks the current appointment before applying an approval. |

Status and replacement buyer proposals are above. The consent, access and reconnection proposal for help.w114 requires private owner review. Check the published text and linked evidence again after rollout or rollback.

### Independent review order

Each branch includes the previous one. Review the difference from its immediate parent so earlier work is reviewed once. Published staging was still `25cea00e` at the last comparison. No deployment or merge was performed.

| Branch | Revision | Scope |
| --- | --- | --- |
| mcp/jan04-approvals | 4bbb9dd1 | Bind all sale parties, contact details, duplicate choice and delivery mode |
| mcp/jan04-bookings | ab372d3d | Manage existing survey and valuation appointments |
| mcp/jan04-current-buyer | 8f916aa7 | Separate buyer rounds and review reset fields |
| mcp/jan04-status | 46df7a9b | Shared hold, withdrawal, chain and resumption workflow |
| mcp/jan04-connections | 4f38ea63 | Connection renewal and test fixtures |
| mcp/jan04-client-compatibility | 840d3b7b and 6863ec64 | Tool annotations, cross-workflow instructions, verification and Help evidence |
| mcp/jan04-task-access | 391dc5e1 | Task permissions, notices and restricted database policy |
| mcp/jan04-connection-access | 771aae72 | Viewer exclusion, mandatory reconnection and separate permissions |
| mcp/jan04-email-queue | 1442360f | Load mail services before opening either queue transaction |
| mcp/jan04-buyer-archive | 3369dfeb and bcb841e2 | Private purchaser introduction archive, stale-save protection and Canonical checks |
| mcp/jan04-staging-privacy | 24dfb412 | Staging and migration privacy SQL, deploy checks and disposable regression tests |
| mcp/jan04-help-drafts | dd0fa93e | Private Help revisions, guarded migration tests and staging trial guide |
| mcp/jan04-browser-pilot | Branch tip | Signed-in browser harness, consent header correction and matching private draft evidence |

An in-memory Git comparison against the two unpublished commits through `a3373d76` found no textual conflicts. The primary workspace also contains uncommitted work. Reconcile the separate evidence lists for help.w017 and retain both decision histories. Check the first-sale handoff and invitation preferences against the latest Add Sale flow. The local changes were never included in these branches or test results.

The Help check now covers 114 registered guides. There were no automatic label proposals. The local review gate passed. Verify client prompts, eligible and restricted accounts and the matching build in Command. Only the owner can approve and separately publish.
