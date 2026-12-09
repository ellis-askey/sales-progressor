# Alignment library integrity audit

## Review layers

- The specification section and Component Acceptance Standard remain authoritative.
- Canonical components use shared categories. The library keeps the existing acceptance records and renders one representative entry per control or variant family.
- Application compositions are indexed by page. The selector mounts one independent example at a time where the application exposes a suitable presentation boundary. Full responsive fixtures open in their own review routes.

## Rendering corrections

The previous library inherited its appearance from full-page fixtures and selected studio styles. The Alignment route now imports the agent styles explicitly. The landing supplies the same appearance attributes that portalled application components read. Field examples use the drawer form scope, and the library theme and motion controls set the same document attributes used by shared controls. The floating-label email is editable. Ordinary hydration placeholders are separate from the intentional skeleton examples.

The active library omits the generic page heading, mock property card, mock activity feed, mock statistics and mock toolbar from the approval workshop. Their original entries and decisions are retained in the approval workshop. Application composition links point to the actual workspace fixtures. The floating-label form example remains in Inputs and fields, alongside the actual task and drawer field examples.

## Composition boundaries

| Page | Independently rendered in Align | Dedicated review and proposed extraction |
|---|---|---|
| Hub | Needs your attention, diary and Weather use their existing exports. Pipeline, exchange forecast, Wins, service split and recent activity use the existing lower workspace with only the selected card data present. | The full Hub review retains cross-card layout and transitions. |
| Reminders | Each of the five bucket variants uses the shared SectionCard, with collapsible empty and loading examples. | Populated file and snoozed groups, escalation, chase and bulk actions stay on the Reminders review route. Independent populated bucket specimens would need an explicit presentation adapter for grouped data and action callbacks. |
| Enquiries | Solicitor ownership, missing contact, transfer and the solicitor picker use local fixture state. The application skeleton also renders directly. | Summary, queue, detail, activity and compact queue retain the Enquiries review route. Propose exporting their presentation slots separately from workspace state if standalone specimens are needed. |
| Completions | Schedule and performance render the existing overview. The active and completed collections render the real collection with fixture selection, sorting and search. | Integrated details, readiness and journey stay on the Completions review route. An independent detail specimen would need a safe details and mutation adapter. |
| To-Do | Reviews use the existing ReviewsSection and synthetic items. | Daily progress, task collection, upcoming, requests, creation, details and activity history stay in the dedicated task preview. Those components presently share workspace and editor state. |
| Updates | The loading composition reuses the actual route skeleton. The library also renders the shared activity-row primitive and filter rail separately. | The filter panel, property activity card, progression card, drawer and all update types have individual acceptance references and use the dedicated Updates review. Extracting their internal presentations requires separating feed state, property selection and drawer focus restoration. |

## Verification boundaries

The local integrity check covers 163 registry records, including their source files and dependency references. It found no duplicate IDs, missing source paths or unresolved dependencies after reconciliation. The browser showed 33 named controls or variant families with no ordinary loading placeholder after hydration. Input and textarea had 8px corners in both themes, and the active field showed a focus shadow. The reduced-motion switch set the shared root flag. All 41 composition selector entries were exercised: 19 rendered inline and 22 linked to a dedicated review. Reminders disclosure, solicitor transfer and the completed collection switch were exercised with fixture data. Prior visual approvals and unfinished acceptance checks remain on their records.

Two local listeners were observed on port 3001 during review. The IPv6 listener returned the stylesheet while the IPv4 probe timed out. During a stalled load the browser showed square, unhydrated fields and ordinary hydration placeholders. This is recorded as a local development reliability issue. No production application defect was confirmed in this exercise.

## Independent registration follow-up

The composition index renders 39 of 41 entries inline, up from 19. Each new inline example mounts application presentation with fixture data. Dedicated workspace reviews remain available for integrated scenarios.

| Page | Inline / total | Added in this pass |
|---|---:|---|
| Hub | 8 / 8 | Existing independent cards retained. |
| Reminders | 8 / 8 | Populated property group with bulk controls, snoozed property group and enquiry escalation. |
| Enquiries | 6 / 7 | Summary, desktop queue and navigation, compact queue and activity controls. |
| Completions | 5 / 5 | Property-details drawer, milestone journey and same-day readiness. |
| To-Do | 6 / 7 | Daily progress, task collection, upcoming, requests and task history. |
| Updates | 6 / 6 | Filter panels, applied filters, property activity card, progression context and progression drawer. |

The Enquiries detail card and To-Do editor still link to their workspace reviews. The detail card combines responsibility and contact changes, operational actions and activity state. A complete safe fixture and comparable interaction baseline were unavailable. The task editor baseline timed out during keyboard opening, so the editor was left in place.

Browser checks exercised all 41 selector options, including 39 inline renders. Dark-theme checks exercised all 33 options across the five affected pages. The mobile Enquiries queue and Completions detail drawer opened from the keyboard with fixtures. The Updates application progression drawer opened from the keyboard on the same property before and after extraction and showed the same milestone and 27% progress. Settled screenshots of that drawer agreed visually. Light-theme workspace screenshots and computed styles matched for the sampled Enquiries summary, queue and dossier, To-Do Today task group, and Updates results, filter rail and property group. The measurements included dimensions, padding and surface colours.

Full before-and-after checks for every responsive state, interaction and theme remain outstanding. Signed-in Current round trips, live mutations and assistive-technology checks were not exercised in this pass. These checks do not change earlier acceptance decisions.
