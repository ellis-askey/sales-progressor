# Appointments in Canonical

## Returning to an appointment · 31 December 2026

The [activity timeline](/dev/canonical?view=appointments&immersive=1&area=sale&example=sale-activity-history&state=8) and [Activity & notes](/dev/canonical?view=appointments&immersive=1&area=sale&example=sale-activity-notes&state=8) each have a Rescheduled case. The two entries use the shared [UK time formatter](../../../../lib/services/appointments/activity.ts). The action timestamp stays with the feed. A move shows the previous and new times, without meeting links or questions. Pre-existing audit messages remain untouched.

The client’s [appointment card](/dev/canonical?view=appointments&immersive=1&area=portal&example=portal-appointment&state=2) keeps its existing controls. The client portal receives fresh data from PortalAutoRefresh when the client returns. An email-link tab checks the same appointment while idle and cannot switch to another contact when a different link replaces the browser cookie. Agent preview keeps its original refresh policy.

Review references include the [fixture assertions](../../../../__tests__/canonical-appointment-booking.test.cjs), [mobile return and draft scenarios](../../../../e2e/appointment-drawer.mts) and [provider and access scenarios](../../../../e2e/appointment-operations.mts). Canonical uses sample data only. Signed-in staging checks are separate from the isolated suite.

## Wiring Phases 5–9 · Local review · 31 December 2026

[All appointment examples](/dev/canonical?view=appointments) retain their original review IDs and sample controls. No component has a real provider, database or email action in Canonical. Reused the previously reviewed provider editors, invitation actions, date picker, review, pending, cancellation and recovery screens, portal cards, calendar, reminder groups and outcome drawer. No new visual states. The shared date tile now receives the whole timestamp so a late summer UTC slot shows the correct UK day. Its existing Hub stylesheet also loads in the booking route.

| Task | Observed result | Evidence |
| --- | --- | --- |
| Book during a call and return to the draft | The agent can abandon or confirm a time without losing their typed note. Changing the time at mobile width and cancelling update the same record. | [Drawer exercise](../../../../e2e/appointment-drawer.mts), 1280 × 820 and 390 × 844 |
| Follow an invitation on a small screen | The client can select a slot, submit a question, confirm, move with the question preserved, cancel and choose to book again. The date tile uses the shared vertical layout and the actions fit the viewport. | Same Chromium exercise, reduced motion, light theme, 390 × 844 |
| Check a delayed meeting | The client can check progress using the same authenticated browser. There is no second confirmation before a definitive result. | [Local scenarios](../../../../e2e/appointment-operations.mts) and [Canonical cases](../../../../__tests__/canonical-appointment-booking.test.cjs) |

The local test substitutes Playwright functions for Next transport. It checks behaviour and computed styling, including the CalendarDateTile and action stack. It cannot certify authenticated routing, real OAuth redirects, physical touch, dark appearance, keyboard and assistive technology or final signed-in visual parity. Keep the page evidence open for these checks. See [operations and release checks](../../../../lib/services/appointments/README.md).
## Wiring Phase 4 · 31 December 2026

The existing UI was confirmed before wiring. The gallery retains sample actions. See [manual appointment](/dev/canonical?view=appointments&immersive=1&area=sale&example=sale-video-appointment-drawer&state=22) or [book during the introduction](/dev/canonical?view=appointments&immersive=1&area=sale&example=sale-introduction-notes&state=5). The manual field accepts a Zoom, Teams or Google Meet participant link. The service used in the local harness is documented [here](../../../../lib/services/appointments/README.md).

| Canonical entry | Verification |
| --- | --- |
| sale-contact-rows, appointment-contact-action, appointment-contact-date | The existing ContactRow takes the extra action and booked date. The test browser opened the video action. UK midnight has a separate date regression test. |
| sale-introduction-notes, appointment-intro-offer | At 1280 × 820, typed notes, abandoned the picker, reopened it and confirmed. The note survived and the introduction remained open. Limited the list height after a full week's times pushed confirmation below the visible panel. Confirm time was fully visible on the second run. |
| sale-video-appointment-drawer | The same drawer selected another slot, moved at 390 × 844, then cancelled. The service tests also exercise competing bookings, independent operator access, no-show, rebooking and correcting attendance. |
| sale-activity-history, sale-activity-notes, hub-today-s-diary, hub-call-details | Checked internal audit, To-Do and diary data on synthetic files. Inspect the integrated signed-in layouts before a pilot. |

Reproduce with [the optional Chromium test](../../../../e2e/appointment-drawer.mts) from [the disposable database runner](../../../../e2e/appointments-db.mts). The drawer test uses light appearance, reduced motion, a synthetic director, browser bindings in place of Next transport and local introduction actions. There is no delivery. Full signed-in, dark destination, physical touch, keyboard and screen reader checks are outstanding. The private Command draft `appointments.direct` adds title, answer, book, change, result and retry. No published Help text changed.

## Wiring Phase 3 · 31 December 2026

Earlier ledger evidence remains at revision 503e88b0. The Canonical review used both appearances at 390 × 844, including duration changes, a closed Wednesday, calendar recovery, retries and the progression team. It did not verify signed-in destinations, physical touch or the full keyboard flow.

[Review Phase 3](/dev/canonical?view=appointments&area=phase3) or [change a schedule in context](/dev/canonical?view=appointments&immersive=1&area=availability&example=availability-booking-rules&state=5). The filter keeps the original card IDs and option indices so existing links, resets and review marks continue to work. Isolated cards have separate drafts. Open a card in layout to share a draft across the settings page. All times and actions in Canonical are local examples. The account destinations and disabled switch are documented in the [service notes](../../../../lib/services/appointments/README.md).

| Existing composition | What to check |
| --- | --- |
| Weekly hours, booking rules, time off | Correct the invalid Wednesday break. Try a team lock or a 45 minute personal length. Add partial leave over the 14:30 call. The warning identifies the original time, which stays booked. |
| What clients see, calendar and video, save changes | Follow the next date from an empty day. Try a failed calendar, loading, time off, notice and daily limits. Open ClientTimesPreview from SettingsActions or AvailabilityPreview. The full drawer uses AvailableTimes and BookingReview. Check retry, team changes and concurrent edits without a real save. |
| Video appointments, invitations, defaults, staff overrides, sample sale | Switch the introduction row separately. Compare self-managed sales with handover. Personal call length and changes per invitation have different permissions. Manual links are direct only. Try a sale creates no records. |

Desktop checks covered the 45 minute picker, recovery and saved state. At 390 × 844 switching Wednesday off preserved the existing call and opened Thursday in the client picker. The phone action row and the developer launcher clearance were adjusted. A dark progression-company layout showed handover and staff policy. These are sampled browser checks. Physical touch, exhaustive keyboard and screen reader checks, and signed-in destination browser testing remain open. Do not treat these checks as production sign-off.

The private Command proposals are `appointments.availability` (title, answer, hours, preview, retry) and `appointments.policy` (title, answer, agency, business, overrides, retry). Both start at version zero. The existing team, billing and Help navigation instructions retain their wording. No Help release has been approved or published.

## Wiring Phase 1 · 31 December 2026

[Review 18 states](/dev/canonical?view=appointments&area=phase1#appointments-sale) across five existing examples. The same controls, state IDs, review ticks and grouped links work in [all 48 examples](/dev/canonical?view=appointments). Reset replays the selected example. Remove the Phase 1 filter when its review is complete. Retain the actual states. No sale, milestone, email, payment, meeting, calendar or portal writes.

| Canonical example | Review |
| --- | --- |
| `sale-introduction-milestone` | Pending and skipped for each party. Start the existing drawer, mark the introduction complete, or skip and reinstate. The real MilestoneRow hides skipped steps and normally reports progress. Use its independent action slot, exclude it from scoring, and use `appointment-skipped-introduction` (the existing NotRequiredRow) for Skipped. The live milestone handlers are never the fixture actions. |
| `sale-video-appointment-drawer` | Pick a vendor, change the recipient before acting, paste a participant link, check a pending Teams meeting, retry just the failed invitation or confirmation, or start fresh purchaser notes. Booking stays independent. On the manual Zoom example choose a time and use `https://zoom.us/j/00000000000` as a dummy value. No link is followed. |
| `sale-introduction-notes` | Book using a manual link during the introduction, or open a new purchaser with no inherited answers. The shared `appointment-intro-offer` keeps notes and script mounted. Only direct booking is offered for manual meeting links. |
| `booking-booking-review` | Check progress on a new booking or a move. Keep the original time in force until the mock success. Checking progress cannot submit the booking again. |
| `exceptions-invitation-link` | Expired, closed, replacement requested and invalid. No host, photo, address, personal accent, email or slot. The full gallery retains the already-booked state for a verified visitor. |

### Integration baseline and owners

The isolated reconciliation combined the four appointment commits through `a6762c6d` with the two local staging commits through `a3373d76` (base `25cea00e`). Git merged CanonicalTheme and Canonical page composition cleanly. Keep unpublished staging work out of the dedicated feature branch. The separate MCP booking work for surveys and valuations does not supply this video journey.

| All 48 specimens, grouped by their ID prefix | Destination after approval |
| --- | --- |
| sale · 6 | Contact rows in ContactsSection, ActivityTimeline on the Activity tab, ActivityNotesCard on Overview, StepsPanel above the respective Solicitor instructed row, AppointmentDrawer and IntroCallDrawer on the file and in Client care. |
| booking · 4 and exceptions · 4 | New public booking and management surface. The same ClientBooking steps and notices handle links and recovery with restricted data. No portal access implied. |
| portal · 4 | PortalOverviewHero before progress, PortalLatestUpdates and existing Updates destination. Only the eligible recipient manages a booking. Opposite side private by default. |
| availability · 6 | New personal account section. Weekly hours, rules, time off, times preview, calendar summary and save bar share a host schedule. |
| appointments · 7 | New policy section within account settings. Agency for self-managed sales, responsible progression business after handover. One principal per side. Off initially, then manual until automation is enabled. |
| connections · 5 | Account ConnectionsMatrix and AddressCard retain email, WhatsApp and sender roles. New calendar selection, video controls and preview need separate consent. Outlook and Teams first, Google and Meet next, Zoom last. |
| hub · 10 | TodaysDiaryCard and daily schedule, Hub and full FutureGlassTodo, CompletionScheduleBoard presentation, four existing groups at /agent/work-queue and the shared call drawer. |
| emails · 2 | Purchaser and vendor previews share AppointmentEmail. Later extract its pure renderer for Studio and the appropriate branded queue sender. |

Existing files stay untouched. Apply the effective file permissions, including demo isolation, when wiring. Skip and restore never invite anyone. Recovering a failed confirmation keeps the existing reservation. Expiry and note isolation here only demonstrate the proposed presentation. Actual grants, buyer-round enforcement, provider checks, calendar holds and delivery are later work.

### Phase 1 review evidence

In the signed-in local gallery, exercised skip, reinstate, introduction completion, switching recipients, invalid and valid dummy links, direct booking with the introduction still unfinished, pending meeting to booked, each email retry, fresh purchaser notes, pending client confirmation and requesting a replacement. Checked the grouped expired link without property details. Sampled the 1280px desktop layout in both appearances, 390px mobile controls and 320px recipient sheet. The first recipient buttons centred the pair of names. The reviewed version uses the contextual button with a full-width avatar, identity and chevron. The error replaces the field hint. No live accounts or provider behaviour tested. Physical touch, screen reader, reduced motion, complete dark coverage, destination parity and owner approval remain open.

## Book during an introduction

Try [the vendor](/dev/canonical?view=appointments&immersive=1&area=sale&example=sale-introduction-notes&state=3) or [the purchaser](/dev/canonical?view=appointments&immersive=1&area=sale&example=sale-introduction-notes&state=4). Open the introduction, type a note and choose **Book now**. Picking a time and confirming changes the video appointment only. The script and notes stay mounted. **Cancel** returns to the offer. **Send booking link** simulates a single invitation and keeps direct booking available. The existing introduction completion action stays independent.

The same picker is available in the [video drawer before an invitation](/dev/canonical?view=appointments&immersive=1&area=sale&example=sale-video-appointment-drawer&state=0). **Invite both** is under **More actions** when both contacts are eligible. A direct booking records no invitation or client question. The appointment status and activity update locally. No request is made to send a message, schedule a meeting or change a sale.

The `appointment-intro-offer` composition is shown inside `sale-introduction-notes`. Its time choices are shared with `sale-video-appointment-drawer`. The development example alone supplies this optional content to the existing introduction drawer. The two drawers continue to use their own completion controls.

On 31 December 2026 the desktop walkthrough checked retaining an edited note, cancelling, choosing an explicit slot, confirming without invitation and booking after a single link. Mobile review at 390px covered the purchaser and the uninvited video drawer. The client’s name stays in the offer during selection. Physical touch, signed-in destination checks and screen reader acceptance remain outstanding. Run `node --import tsx --test __tests__/canonical-appointment-booking.test.cjs` for mock state checks.

Open /dev/canonical?view=appointments using the signed-in development site. The gallery needs no separate preview server. The older standalone prototype is historical reference only.

## Source of truth

The [video appointment drawer](/dev/canonical?view=appointments&immersive=1&area=sale&example=sale-video-appointment-drawer&state=2) is shared between the sale and Hub. The contact camera opens the appointment. The separate introduction drawer owns notes and timing. The preview passes only the selected party’s summary as an agent-only prop, separate from the booking record. The client’s question appears once a time is booked. The diary and sale retain their own outcome actions. No integration is connected.

The three provider examples use local SVGs from [Zoom](https://github.com/gilbarbara/logos/blob/main/logos/zoom-icon.svg), [Google Meet](https://github.com/gilbarbara/logos/blob/main/logos/google-meet.svg) and [Microsoft Teams](https://github.com/gilbarbara/logos/blob/main/logos/microsoft-teams.svg) in the Logos collection. Other platforms use the generic camera. The provider name stays in text in every case.

On 30 December 2026 the old details view buried the question below the meeting metadata and required a second drawer to see the agreed timing. The revised view uses GlassDrawer, ContactAvatar, the contact status camera, the shared Accordion and action buttons. Times are grouped by day for booking and rescheduling. The meeting summary belongs to AppointmentDrawer. Only the gallery reserves extra space for the developer feedback launcher on mobile.

After the spacing and scroll fixes, the 312 × 675 preview showed an intact status and a 436px scroll area above the actions. History expanded and Reschedule remained accessible. At 390 × 844 the available times and Back action worked with the Report launcher clear of the footer. Restored the desktop viewport after testing.

Browser samples included opening from a contact, returning from View notes, booking for the client, rescheduling, outstanding outcomes, a completed call and the three platform marks. Checked light and dark themes and phone widths of 312 and 390 CSS pixels. The small-screen pass found a split status word, overlap with the Report launcher and notes extending beneath the footer. Isolated render checks covered both parties across eight statuses and four provider variants with the surrounding controls stubbed. This is development evidence only. Real devices and destination screens remain to be checked.

Use the exports in components/appointments directly in the eventual TSP screens. Pass live data and callbacks only after wiring is approved. Keep the same component imports, styles and drawer hosts. The existing transaction IntroCallDrawer accepts a separate in-memory action adapter for review. AppointmentEmail and the eventual sender should share renderAppointmentEmail.

AgentExamples, ClientExamples, EmailExamples, SettingsExamples and fixtures are development-only controllers. They provide sample identities, dates, actions and outcomes. Never import these in customer screens. Keep state selectors, seen ticks, drawer launch buttons, empty-state explanations and simulated external destinations in Canonical. Ticks are local browser preferences. Each card has its own scenario and resets independently.

## Contact video action

The existing `appointment-contact-action` in `sale-contact-rows` and `sale-introduction-milestone` uses CommsButton and Tooltip. The plain and filled VideoCamera pair left seven states looking identical. Colour alone would make the states hard to distinguish. The proposed variants combine the same Phosphor camera with a status mark inside the existing button. The name and tooltip explain the result, and the scheduled date stays on the contact. The contact's portal dot and other actions are independent.

The compact CommsButton and menu previously ranged from 30 to 32px tall. A status mark crowded the camera at that size. The proposed glass variant uses the Hub's circular action and the shared GlassLayer from Providers. The Hub bevel alone has no spring. The button keeps the hit target steady as the lens moves. Only this Canonical review opts in.

The camera stays plain before an invitation. An amber clock means the client still needs to book. A solid blue camera means the call is booked. An amber alert needs an outcome. A green tick confirms completion. A slash means cancelled, a red cross means no-show and a minus means not required.

On 30 December the contact review compared 18px icons in 36px circles with the previous sizes. The narrow preview measured 390 CSS pixels with no page overflow. Checked the booked and uninvited pair, the appointment drawer, the contact menu, the hover tooltip and light and dark surface colours. The clock now sits away from the camera lens. The clear glass originally sampled the dark foreground from a translucent button. It now uses the theme surface. The row checks covered nine presets in both layouts, including unchanged communication links for the existing variant. Physical touch, reduced motion, WebGL fallback and screen reader acceptance are outstanding.

### Contact spacing review, 31 December 2026

In [Contact rows, No-show](/dev/canonical?view=appointments&immersive=1&area=sale&example=sale-contact-rows&state=7) the compact glass variant of `shared-comms-button` now uses 40px circles, 18px icons and 10px gaps. The existing 44px touch rule still applies where it did before. The original contact and solicitor controls keep their existing sizes.

Checked both sample contacts in light mode. At 1279 × 800 the Call and WhatsApp lenses expanded clear of their neighbours. At 320, 360 and 390 CSS pixels wide, the dot and chevron sat beside the identity and all five actions fitted together below. Verified in a resized desktop browser. Physical touch and dark mode for this revision remain open.

### Booking confirmation review, 31 December 2026

[Confirmation and cancellation](/dev/canonical?view=appointments&immersive=1&area=booking&example=booking-confirmation-cancellation&state=0) shows the appointment date using `calendar-date-tile`. The saved question uses `hub-operational-accordion`. The full date and UK time remain readable beside the decorative tile. The portal primary keeps its gradient and press treatment without a glow in client booking. Reschedule and Cancel booking use the shared ghost actions and wrap when space is limited.

Checked the grouped example in light and dark Canonical, including a keyboard toggle, a booking without a question, cancellation, rebooking and the rescheduled date. At 320 and 360 CSS pixels the time range and UK time fit together. Verified the primary shadow was absent through picking a time, review, confirmation and cancellation. The preview colours remain fixed examples for each party. The portal saves an individual accent in Contact.portalSettings. This preview reads no customer settings and sends nothing.

### Diary and booking issues review, 31 December 2026

[The Hub examples](/dev/canonical?view=appointments&immersive=1&area=hub&example=hub-today-s-diary&state=0) group the diary with today’s to-dos. The calendar, full To-Dos list and [Reminders](/dev/canonical?view=appointments&immersive=1&area=hub&example=hub-needs-your-attention&state=0) have separate contexts. This avoids suggesting that all three pages share a dashboard. The diary uses the property photo, address and locality, with the caller beside the time. Reminders use `reminders-property-header` and `reminders-expanded-row`. Participant initials can appear without adding chase details.

[Booking issues](/dev/canonical?view=appointments&immersive=1&area=exceptions&example=exceptions-invitation-link&state=0) use the client booking layout and portal actions. The `BookingLayout` composition puts recovery above the property on narrow screens. `BookingNotice` owns the letter and undated calendar artwork. An existing appointment uses the same dated summary as confirmation. A callback request and a replacement link have separate local results. No messages or provider requests leave the preview.

Checked grouped examples at 1280 × 720, 390 × 844 and 320 × 740, including a dark diary and dark reminders. Reviewed the outcome and video drawers, date switching, reminder details and snoozing, closed and expired invitations, requesting a link, managing an existing time, requesting a callback, calendar retry, a conflicting reschedule and keyboard retry after interruption. The full gallery exposed a missing date on the invited portal card. After correcting it, checked invitation, hidden, purchaser and vendor bookings, rescheduling and cancellation. All 48 cards rendered in nine sections without horizontal card overflow at 1280 and 390 CSS pixels. These are sample layouts. Physical touch, assistive technology and comparison inside the signed-in destination pages remain open.

## What to review

Open [Contact rows](/dev/canonical?view=appointments#appointment-sale-contact-rows) or [the grouped sale layout](/dev/canonical?view=appointments&immersive=1&area=sale&example=sale-contact-rows&state=0). The arrow on an example opens its grouped layout. Related examples share sample data there. Reset restores the starting example. Changing examples starts a new scenario. These layouts show the relevant parts of each page.

| Area | Canonical examples and the UI they use |
| --- | --- |
| Sale page | `sale-contact-rows` uses ContactRow. The video action opens the appointment drawer. The contact detail shows the scheduled date and time only while booked. These replace the separate list and summary. `sale-activity-history` uses ActivityTimeline. `sale-activity-notes` uses ActivityNotesCard and opens the same timeline from View all. `sale-introduction-milestone` uses MilestoneRow. `sale-video-appointment-drawer` links to the existing IntroCallDrawer in `sale-introduction-notes`. |
| Client booking | `booking-property-host`, `booking-available-times`, `booking-booking-review` and `booking-confirmation-cancellation` are new booking steps. They use the shared controls and fixture party colours. |
| Client portal | The grouped view uses PortalOverviewHero. `portal-latest-updates` and the portal overview share PortalLatestUpdates, PortalUpdateRow and PortalUpdateMessage. `portal-appointment`, `portal-manage-appointment` and `portal-other-party` show the new client actions and limited visibility. |
| Availability | `availability-weekly-hours`, `availability-booking-rules`, `availability-time-off`, `availability-calendar-video` and `availability-what-clients-see` show new settings in the account layout. Try the inline hours editor and `availability-save-changes`. |
| Agency settings | `appointments-video-appointments`, `appointments-invitations`, `appointments-follow-up-emails`, `appointments-appointment-defaults`, `appointments-client-portal` and `appointments-staff-overrides` use existing account cards and controls. `appointments-sample-sale` illustrates the rules locally. |
| Connections | `connections-email-whatsapp` and `connections-sending-addresses` use ConnectionsMatrix and AddressCard with local actions. `connections-calendars`, `connections-video-meetings` and `connections-booking-preview` demonstrate the proposed provider options. |
| Hub & diary | `hub-today-s-diary` and `hub-daily-schedule` use TodaysDiaryCard. `hub-calendar` uses CompletionScheduleBoard. `hub-today-s-to-dos` and `hub-to-dos` use FutureGlassTodo. `hub-needs-your-attention`, `hub-coming-up`, `hub-on-autopilot` and `hub-snoozed` use the Reminders section and row. `hub-call-details` opens the appointment drawer. |
| Emails | `emails-purchaser-email` and `emails-vendor-email` show appointment copy through the existing Studio email renderer. |
| Booking issues | `exceptions-invitation-link` and `exceptions-unavailable-dates` use booking notices. `exceptions-booking-conflict` and `exceptions-booking-recovery` reuse AvailableTimes and BookingReview. |

## Review checks

On 30 December 2026 the review covered all nine areas with browser samples at 1280 × 720 and 390 × 844. Samples included checking both parties' scheduled times, opening the appointment drawer, following View all to the timeline, managing a portal booking and opening a call outcome from a task. The fixture uses 12 January as the sale review date. Overview shows relative days, history shows when the booking was made and the contact row shows when the call is due.

Isolated render checks exercised 203 starting states individually and in grouped layouts with external components stubbed. Separate checks covered the nine contact presets in both layouts, the eight call states, changing and cancelling bookings, and privacy of other-party updates. The checks do not establish visual acceptance of every state.

Dark theme checks covered the contact rows, timeline, Hub and settings. AccountCard has a fixed white background. The appointment settings use its style prop at night with the agent glass tokens. Checked the text and background on all 14 cards in both themes and inspected Weekly hours in the browser. Other account pages are unchanged.

The earlier review also sampled slot selection through confirmation, the introduction drawer return path, inline working hours, discarding settings and the Outlook editor.

Approval, full assistive technology testing and comparison in the destination pages remain open. None of these samples verifies delivery, provider access or persistence.

Check both parties, cancelled and elapsed appointments, and the absence of client activity before invitation. Confirm the video appointment opens over the page and the introduction drawer returns to the appointment without a sale write. Try a slot conflict and recovery, cancellation, booking edits, provider disconnection, time off, task outcomes and both email recipients. Check narrow layouts as well as desktop. When integrating, compare the same fixtures in the destination layouts before enabling live actions.
