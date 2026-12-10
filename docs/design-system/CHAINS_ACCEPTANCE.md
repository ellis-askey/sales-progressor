# Chains first-pass acceptance

The Chains compositions render the production summary, card, ordered chain structure, setup and chain-free cards, check-in list and exchange checklist. Review individual specimens in Align under Chains. Use /dev/chains-review for a populated or empty portfolio with synthetic records. The production workspace remains the source for account-scoped data.

The structure uses authoritative display levels and lists onward branches separately. The marker identifies the representative sale. The managed-file total can be greater than one. Connection and invitation states describe participation. Exchange readiness comes from the existing exchange checklist.

| Requirement | Status | Evidence |
| --- | --- | --- |
| Five signed-in collections and search | Verified | Switched across all five collections on localhost. Needs chain setup contained 25 records. The other collections were empty on the signed-in account. Searching for an unmatched string displayed the filtered empty state. |
| Existing drawer opens | Verified | Opened and closed the existing Chain dialog from a setup card. |
| Authoritative chain services and permissions | Verified in source | Existing scoped read services, mutation endpoints and ChainDrawer source are unchanged. |
| Current round trip and drawer parity | Not verified | The switch updated its pressed state during the check. A completed server-rendered round trip and visual comparison were not observed. |
| Populated preview and Align parity | Not verified | Synthetic fixtures are registered. Browser navigation timed out before the populated compositions could be inspected. |
| Theme, responsive and accessibility matrix | Not verified | Compact overflow observed and targeted by the toolbar recomposition. Both-theme visual parity, zoom, short viewport, touch, keyboard and assistive technology coverage remain incomplete. |
| Operational writes and communications | Not verified | No chain updates, invitation sends, calls or email sends were exercised on staging records. |
