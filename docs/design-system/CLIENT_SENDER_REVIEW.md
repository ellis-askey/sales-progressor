# Client sender identity

[Sender examples](http://localhost:3001/dev/canonical#agency-branding-sender) · [Interactive setup](http://localhost:3001/dev/canonical#agency-sender-journey) · [DNS record](http://localhost:3001/dev/canonical#shared-dns-record)

## Guided configuration

Use Setup family and Scenario to reach 38 scenarios, including the full record collection, ready-to-check domain and submitted IT request. The journey has a separate simulated response selector. The message header uses an illustrative subject and the assigned-sale example for sender details. It does not fetch a real message. Close setup returns to management without undoing a saved request. Resume returns to pending work. The record navigator and collection use the same records. Navigation never marks a record complete.

### Routing and sender authentication

The domain creation route appends an MX record for progression on the agency domain, targeting mx.sendgrid.net. The domain check uses the SendGrid authenticated-domain result and aggregate DKIM and sending-host fields. The MX record is separate. The scheduled check-domains job uses resolveMx and looks for a SendGrid exchange. It stores inboundMxValid, without testing priority or end-to-end delivery. The sender resolver can use that host as both From and Reply-to for a generated domain sender when higher-priority identities do not apply. The DNS administrator must determine priority. Sales Progressor supplies no value. Existing mail and website entries must remain in place.

The IT preview shows the exact instruction payload, including MX, not the generic email wrapper. Consider updating the shared CNAME-only introduction and exposing the separate routing check and last check time in the status API. These changes need separate approval.

## Review guide

Use invented addresses under example.test. Start with the platform sender, choose a method and enter an address. For single-address setup, use the example link. Set the simulated response before submitting. For DNS, choose the provider, copy the records, try an IT handoff and check the domain. Switch the simulated response to Success to recover. Leave setup and Resume saved setup exercise an in-memory return. A page reload resets the example. These operations have no provider or mailbox access. Clipboard actions copy the displayed example text.

| Area | Reviewable conditions | Evidence boundary |
| --- | --- | --- |
| Current identity | Platform, agency default, per-business agency address, authenticated domain, missing preview or logo, long addresses | The owner example comes from previewClientAddresses. The business’s general default is excluded from this client-facing ladder. Other message types can use different senders. |
| Method and entry | Choose, back, blank, malformed or duplicate address, existing pending address, new address, replacement | Work-address restrictions are enforced on the server. The simulation illustrates personal-address rejection using Gmail and Outlook. |
| Inbox | Pending, resend, resend failure, pasted link, processing, rejection and retry, verified | An existing SendGrid sender may be reused without sending a new email. A confirmed request does not prove delivery. Invalid input, token rejection and confirmation of a different sender have server errors. Expiry and reuse cannot always be distinguished. The server rechecks the saved address even after a rejected token. |
| Domain | New and resumed records, provider chosen or unknown, long names, short and full host, copy success or failure, CNAME and MX | The provider selection affects instructions only. Detection uses nameservers in production. No DNS entries are written by the interface. |
| Checks | Pending, unrecognised, partial, failure, retry, authenticated, activation outstanding, active | The service combines either DKIM result with mail_cname. It does not expose individual results, the cause of a failure, or an MX verdict here. Checking a matching domain also activates the address. Submitting an address against an already verified domain can activate it immediately. |
| IT | Validation, submission, rejection, retry and rate limiting | Success indicates acceptance only. The generic email endpoint provides a 429 response. No countdown or sender-specific resend quota is assumed. |
| Access and retrieval | Restricted, expired session, read-only, unavailable, retry, initial and DNS skeleton, refreshing, incomplete information | Owner-only client routes. Read-only and example refresh are design fixtures. A session redirect is handled as authentication loss. Existing data stays visible during routine checks. |
| Motion and layout | Keyboard, reduced motion, narrow and wide layouts, interrupted transitions | Use the specimen width controls and system motion preferences. |

## Decisions requiring separate approval

- Both creation paths write the same client relationship field. Once the replacement is saved the previous address is no longer retained there. Consider storing pending changes separately and swapping only after confirmation. There is no built-in rollback.
- The GET endpoint returns the oldest non-removed agency domain. Its method is inferred from a verified domain match. A pending domain may look like a single address. Persist the method and domain identifier on the business relationship and recheck ownership on activation. Until then the UI uses matching returned records and offers the inbox alternative. Creating a second domain may require entering the address again to retrieve the right saved records after a reload.
- The scheduled check-domains job collects verified domain names across agencies. Review tenant-scoped proof and the scope of single-sender checks before changing eligibility. Bind verification writes to the original pending address to avoid concurrent changes being applied to the wrong proposal.
- The instructions endpoint checks session and rate limits but accepts caller-supplied record text. Its fixed introduction refers only to CNAMEs. Replace it with an owner-scoped server template built from a verified agency/domain lookup. The new body specifies each actual type and notes the subdomain MX record. The saved record supplies no MX priority.
- The live resolver can also choose an agency address when eligible, a generated address on an authenticated domain or the platform fallback. Reply routing can use the same sender, a sale-specific address or a fallback. Connecting a mailbox remains separate. The simulated fallback is an example, never a second production resolver.

## Official provider references

[Cloudflare records](https://developers.cloudflare.com/dns/manage-dns-records/how-to/create-dns-records/) and [verification proxy guidance](https://developers.cloudflare.com/dns/proxy-status/), [GoDaddy](https://www.godaddy.com/en-uk/help/add-a-cname-record-19236), [Namecheap](https://www.namecheap.com/support/knowledgebase/article.aspx/434/2237/how-do-i-set-up-host-records-for-a-domain/), [123-reg](https://www.123-reg.co.uk/support/domains/how-do-i-set-up-a-cname-record-on-my-domain-name/), [IONOS](https://www.ionos.co.uk/help/domains/general-information-about-dns-settings/managing-dns-settings-in-control-center/) and [Squarespace](https://support.squarespace.com/hc/en-us/articles/31119879125645-DNS-records-for-web-hosting).
