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
