# Professional welcome

## Review locally

Use **Welcome** in [Canonical](/dev/canonical?view=welcome). Full walkthrough starts with a simulated account. The chapter menu jumps to a particular step. The example uses fictional people and property details. No account, file, payment or email is created there. The real welcome begins on the signed-in Hub following the normal authentication handoff.

- [Frame review](/dev/canonical?view=welcome&chapter=desk) includes the time slider. Frame, appearance and chapter can be shared without any user details. This control belongs to review only.
- [Agency email](/dev/canonical?view=welcome&chapter=agency-email) and [Progression email](/dev/canonical?view=welcome&chapter=progression-email) open on the same frame. Rose & Vale and Orchard Progression are fictional sender marks for Canonical. In the app, show the current agency’s own uploaded logo if available. Keep the sender’s name readable when an image fails or is unavailable. Maple Law is the fictional solicitor in the film.
- [Deadline to Hub](/dev/canonical?view=welcome&chapter=deadline) opens before the missed deadline. Follow the colour from the overdue reply through the glass to the Hub bell. Scrub across frames 2064 and 2065 to check the address and solicitor stay aligned. [Overdue chase](/dev/canonical?view=welcome&chapter=handover) plays the interactive version.
- [Email choices](/dev/canonical?view=welcome&chapter=choices) includes examples, a simulated test and failure cases in the options menu. Change switches, choose **Finish later**, then **Continue your welcome** to check the selection.
- [First exchange](/dev/canonical?view=welcome&chapter=exchange) and [a sale without the offer](/dev/canonical?view=welcome&chapter=standard) show the difference in terms.
- [Progression business](/dev/canonical?view=welcome&chapter=progressor), [missing client fee](/dev/canonical?view=welcome&chapter=fee), [team member](/dev/canonical?view=welcome&chapter=team), [linked agency](/dev/canonical?view=welcome&chapter=linked) and [replay](/dev/canonical?view=welcome&chapter=replay) cover different levels of access.
- [Final sale check](/dev/canonical?view=welcome&chapter=final) and [Hub receipt](/dev/canonical?view=welcome&chapter=receipt) use the application components with sample callbacks. The scripted sale editor, completion and Hub in the full walkthrough remain simulations. Check actual data entry on a disposable local account.

## Composition

Keep Skip and the theme control within the film. Replay is available from Help and in Canonical. Changing theme should reveal the room from the button and preserve the current frame, draft choices and reading position. Honour reduced motion and keep theme changes local to Welcome.

WelcomeProvider owns one modal dialog and restores the Hub on exit. WelcomeFrame mounts the same React scene in an isolated document to keep its global styles and animation clock out of the shell. The real switches, buttons, tabs, ticks, avatar and email rendering are shared. The animation uses sample transactions. Film actions cannot write to a sale. The reduced motion treatment uses manually advanced scenes. Artwork substitutes for the glass renderer if WebGL is unavailable. Release checks should include a physical iPhone with the browser controls visible and the keyboard open, Android, keyboard navigation, dark appearance, reduced motion, interrupted loading and a lost connection during save.

The Hub offers a return to incomplete setup. Help replays only the film. Email recommendations are a private draft until explicitly confirmed. Check the selected delivery categories separately from invitations and introductions on a new file. The first sale check reads live settings again. Uploaded files pass to New sale in memory and use the normal parser. The user can also enter a missing address manually. Normal sale validation, draft recovery, duplicates, assignment and payment checks remain in the sale flow.

### Mobile handover and document review

The sign-in page fits the available screen when it can. Allow scrolling when the keyboard, error text or cookie choices need room. The sign-in tiles fade into place before their glass hover effect loads. Follow the circle and tick across the Hub transition. The first personal greeting belongs to Welcome. The Hub can load while the mark finishes, and reduced motion skips the drawing.

Select the row to preview a message. Only the active row shows an eye. Its switch remains a separate action. The timing link reveals the schedule in place. Keep the sender, recipient and subject together above the email. Leave the header free of extra icons. Show **Finish later** on the left and **Confirm my choices** on the right. The five rows leave equal space above and below wrapped descriptions. All five choices fit at 390 × 690. At shorter heights or with longer text, scroll the list above the actions. In the live welcome, **Upload memorandum of sale** opens the file picker immediately. Cancelling leaves the current route and any postcode intact. The Canonical version uses a sample and has no file input.

The [test action](../../app/actions/welcome-examples.ts) rebuilds the selected example on the server. Canonical and Help replay cannot send mail. The idle Canonical footer stays clear until a simulated test starts. Check the label stays visible as the glass moves between recipients inside the Welcome frame. Check reduced motion, an edited address, test failure and retry without changing any switch.

Local checks covered Chromium and WebKit at phone sizes, light and dark choices, reduced motion, delayed sign-in and desktop drop. A synthetic PDF reached the New sale parser request once with its contents intact. The test supplied a simulated extraction result. A physical iPhone check and a live extraction check remain separate.

### Mobile Auth layout

Use `AuthFrame` for sign-in, registration and recovery and `InvitationFrame` for team invitations. Both share `AuthViewport`. Canonical → Auth shows the form states and spacing. Use the standalone pages to check scrolling, keyboard clearance and cookie controls.

Reserve the single light sweep for the main Sign in button, including its initial disabled state. Registration, verification, invitations and recovery keep their entrance motion without the sweep. Reduced motion disables it.

Registration fits at 393 × 736 and 390 × 690 with the browser controls visible and the consent prompt dismissed. Spacing adapts to the available height. Keep the type and touch targets at their usual sizes. When a smaller screen, keyboard, errors or larger text need more space, let the document scroll over the fixed scene. The logo fades as a unit near the top and returns on the way back. Keep the cookie shortcut clear of the final action and the account guide.

On a first visit the cookie notice measures its final width before appearing. It fades in from the right, with a stationary fade for reduced motion. Check the first visible frame on a narrow and a wide screen, then open **Manage**, dismiss with Escape and check focus returns. The shared `cookie-banner` component still changes shape when someone opens preferences or saves a choice.

Run `e2e/auth-mobile-layout.spec.ts` with `AUTH_E2E_ORIGIN` set to a local server. The reduced viewport check simulates lost height. Also check Safari on an iPhone with the onscreen keyboard open, including returning from the second registration step.

## Release checks

Read the [product decisions](../PRODUCT_TRUTH.md) before enabling any offer. Apply the agency allowance and private Help revision migrations before deploying matching code. Keep the payment configuration, terms and email delivery configuration aligned with the release. Check a personal test using a controlled inbox with delivery enabled, a real parser response on a synthetic document, a provider return and a Stripe test-mode card before release. Review the Command drafts for the matching build. No product or pricing switch is changed by Canonical.

Setting WELCOME_JOURNEY to false restores the earlier UI on the next server render. It does not reprice a sale, undo consent, delete a saved file or remove a used allowance. Keep the billing code and ledger when rolling back the welcome. Recheck Help against the active UI and preserve any owner edits.
