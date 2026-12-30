# Professional MCP pilot • 4 January 2027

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

30 December verification on disposable Postgres passed 44 checks including an ordinary relist, preserved seller choices, six defaults, current parties and rejection of the former recipient. The standard MCP suite passed 152 tests in 11 suites. The schema registry detects fields and models that need classification. Its review group remains open, especially call notes. No relist tool is registered.

Private guidance proposal for help.w029, keys `finish` and `retry`. Current published wording needs retrieval in Command. Proposed addition for eligible file owners in the January pilot. “After you add the replacement buyer, check their email and key date settings. The previous buyer’s choices do not carry over. The seller’s choices stay in place.” Evidence is the relist transaction, the schema registry and local acceptance run. Review against the matching build before approving or publishing.

## File status • 4D

The two operations `preview_change_status` and `change_status` take the professional catalogue to 100 tools. Hold, withdraw and resume use the same sale status service as the signed-in app. The approval is specific to the user, connection, file, buyer round, inputs and previewed state. The transaction consumes it with the file mutation, reminder changes, chain withdrawal, split and any permitted queue insert. An intercepted withdrawal creates no neighbour delivery jobs. The ordinary app keeps its existing post-commit notification path.

30 December local acceptance passed 59 checks, including 15 status cases. A three-link chain split detached the expected side, left no queue entry, retained milestones and preserved the buyer. The next resume moved the reminder by the simulated one-day gap and left reconnection pending. A changed neighbour, changed reason, changed file, missing approval, replay, exchange, invalid date and other agency were refused. The ordinary service created a hold before relist. The UI, live delivery, post-commit tracking and signed-in connector approval still need independent verification.

Stop for app review on branched or non-contiguous chains, missing buyer round, confirmed exchange or ambiguous historic chases. Closing a sale uses the existing exchange and completion workflow. Relisting remains separate.

Private copy proposal for eligible pilot file editors, help.w028 keys `finish` and `retry`. Retrieve the current wording in Command. Proposed addition for the January pilot. “Check which chain positions and reminders will be affected before you approve. A hold date is a reminder to review the sale. Resume only if the same buyer is returning. If the details change, ask for a new preview.” Review the linked status service, approval card and signed-in workflow against the release build. No guide approved or published here.

## Connections and integration verification

OAuth renewal replaces the refresh handle in one conditional database write. The resource stays fixed from authorisation through renewal. The existing replay policy revokes the connection and expires its outstanding approvals. No grant, role, schema, delivery or feature setting was changed on a shared environment.

All 25 store checks passed on disposable Postgres, including concurrent renewal, binding to the original resource, revocation and restricted-role separation. Run `node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/mcp-oauthstore-verify.ts`. The harness uses its own temporary directory. The separate Jest suites require port 5460 to 5469 on loopback. Set MCP_TEST_PORT if the default is in use.

The first integration run passed 82 of 97 tests. The test buyer now references the active round. Web approval tests assert the rendered different-account refusal. Email tests check the absence of the actual recipient address, allow the authorised sender and assert the structured delivery fields. No customer data is used. A rerun passed 92 of 97 in 13 of 14 suites. All five remaining cases fail creating a task. The service asks for the creator's profile image using a restricted database account. Do not expand the database grant. First resolve the difference between agency and internal tasks in the app and MCP, including who can read internal notes on an outsourced file.

Help impact: investigate — the existing reconnection path remains. No dedicated guide for professional connectors was found. Verify the intended audience, consent text and reconnect instructions after the scope decision. The disposable harness and synthetic buyer fixture have no customer steps.
