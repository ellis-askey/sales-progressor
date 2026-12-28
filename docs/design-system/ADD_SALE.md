# Add Sale on staging

## Entry and handoff

The new journey runs at `/agent/transactions/new`. Welcome hands over the chosen document or postcode without a second picker. The rail, Hub and Clients use the same journey. Existing client access, assignment, card requirements and progression terms are resolved on the server. A fresh agency's first sale returns to Hub. The ordinary route opens the property file. The property overview design stays in its own workstream.

`/dev/canonical?view=add-sale` offers eight examples to authorised reviewers. Open each directly or choose **Use sample memo**. The gallery uses the same controls, property renderer, review and creation motion. Drafts and attachments stay in memory. Reopening an example allows draft recovery until the page is reloaded. A simulated failure or slow save is a gallery setting. It does not change live submission behaviour.

## Checks for a release

| Where | Expected outcome |
| --- | --- |
| Welcome, rail, Clients | One document selection, the correct client and role, and a usable manual fallback. |
| Extracted file | Confirm or correct the property, people and firms. An uploaded memo starts with both receipt choices ticked. Clearing one leaves that side outstanding. |
| Handover | The agency supplies a named buyer and seller each reachable by email or phone, both solicitor firms with named handlers, tenure and funding. Staff entering a client file directly can start with fewer details. |
| Chain | Check above and below order, unknown links, existing files and a chain-free sale. Only selected and eligible invitations can send. |
| Money | Check fee terms and VAT, separate solicitor referrals, card gates and eligible first exchange wording. Creating a draft does not reserve the offer. |
| Emails | Check a recipient, edit just their invitation and reopen the draft. Shared designs and templates require director or business owner access. Changes to those shared settings take effect when saved. |
| Drafts | Save and reopen from the same account. Another creator cannot see the draft. A second tab must reopen after a revision conflict. |
| Creation | On a slow response the animation waits. A successful save stays visible through navigation. Failures after creation identify the outstanding work. Retrying the same saved request must resolve to the same file. |
| Accessibility | Check narrow and wide screens, keyboard, focus return, device text enlargement, reduced motion, day and night themes and the iPhone file picker. |

## Evidence and boundaries

Local signed-in browser checks used synthetic staging agencies and a linked progression business. They covered mobile manual entry, ordinary and first-sale destinations, document extraction and reopening, director and negotiator invitation editing, a staff member's client rate, and the Canonical sample. API and database checks covered staff creation, cross-user isolation, viewer refusal, duplicate handling, handover readiness, both solicitor fees, link order and one-sided memo receipt. The type check and regression tests accompany this change. A physical handset, external mailbox delivery and real card authorisation need separate review.

The staging switch is `ADD_SALE_GLASS`. Setting it to `false` restores the legacy entry. Production stays on its previous flow unless explicitly enabled there in a later release. Keep the additive intake table and attachments on rollback. The legacy screen cannot resume the new private drafts.

## Command review

Help records `help.w016`, `help.w017`, `help.w018` and `help.w019` cover the four journeys. Changes to answer, start, finish and retry remain drafts. The evidence also touches existing file setup, fees, ownership, replacement buyers, completion dates and billing. Review the differences in Command before approval. Publishing is a separate owner decision.

## Staging review, 28 December 2026

- Open `/dev/canonical?view=add-sale` for the eight journeys. The same overlay catalogue is available under `?view=overlays`. Add `&overlay=property`, `&overlay=transfer`, `&overlay=uncertain` or any other SaleGallery overlay ID to open it directly. Use New to identify the current examples. An Old label applies to Add Sale only. Shared pickers may still be used on the file.
- Examples use the app components and synthetic data. Staging verification of saved data, uploads, permissions and provider responses requires a signed-in account on `/agent/transactions/new`. The gallery never approves a component or sends a message.
- A selected address carries its town and postcode from Welcome. When a lookup fails, manual entry stays available. Compare units, addresses with and without town, joint buyers and seller details before choosing to create a separate sale.
- Replacing a buyer takes the selected draft revision, joint buyers, attached papers and memorandum. Only fill an empty photo slot. Apply receipt decisions individually. Never send a new invitation as a side effect of transferring attachments.
- Review checks the latest office settings before creation. A new snapshot requires another review. A lost response offers Check sale status. Recover by draft ID before retrying. A partial success points to the existing sale. Invitations are handled after chain links, with failed recipients reported separately.
- Exercise one-off emails, shared template permissions, no-contact handover errors, billing holds and role-restricted outcomes. Check light and dark in the live shell, the gallery and inside Add Sale. Motion follows the initiating control. Reduced motion or an unsupported transition API applies the theme immediately.

Run the sale intake and transfer tests alongside the chain, relist, address, progression fee and Help suites. Repeat mobile visual review on staging before sign-off. This change does not grant design approval or enable production.
