# Automated emails first-pass acceptance

## Control centre

The existing appearance gate mounts a separate control centre. It places run status and scoped counts above the workspace, with a dated email schedule as the main working surface and attention and coverage alongside it. Insights retains the file, chase performance and email health views and adds a travelling selection for the existing 7, 30 and 90 day periods. The schedule groups emails by London date and property, and keeps queued entries, estimates and sent records in distinct sections. Shared property actions appear once per date and property. The existing detail drawer uses its Future Glass shell, with the email rendered inside its own sandbox.

## Operational sources

| Information | Source and meaning |
|---|---|
| Platform run records | Latest stored `JobRun` for client chase, solicitor chase and queue dispatch, visible to existing administrators. Start without a finish is an unfinished record. A finished successful wrapper is a completed job, including jobs that chose to do no work. It cannot establish delivery, a partial outcome or whether a later run was missed. |
| Queue and reporting | Existing Automated Emails list, overview, coverage, attention and analytics services. The date counts only persisted pending queue entries scheduled within the London day. Past scheduled entries remain queue records and retain their original date. |
| Upcoming chases | Existing forecast and its working-day and eligibility logic. Future Glass refreshes the forecast directly from the scoped service, so a refresh rechecks file eligibility and visibility. Forecast rows remain conditional. Forecast counts are independent of the persisted queue. Source caps remain visible. |
| Current effective content | The existing chase preview action renders against the current file and override data. The new read-only adapter first enforces the scoped book and active purchaser round. |
| Stored content | The existing queue/message preview actions read persisted payloads and recorded HTML where available. The solicitor history action explicitly falls back to a summary for legacy rows without stored HTML. Future Glass reloads the stored preview after a confirmed queue edit. |
| Per-file coverage | The service gives each active file exactly one bucket. Pause precedes missing information, then opt-out, then covered. The donut uses those counts and requires them to reconcile with the total. |

The existing client and solicitor cron paths use separate schedules. Queue dispatch has its own cron. Next configured invocation, confirmed missed runs and per-run partial outcomes are not exposed in this pass. Future Glass discloses failed per-file forecast reads and identifies the global client-chase gate. Projections remain conditional. Confirmed missing runs and per-run partial results need separate operational review.

The legacy queue preview permission check is narrower than the list for an assigned in-house negotiator, and broader than the list for an administrator. The Future Glass read adapter adds the workspace boundary before invoking the existing preview and retains the legacy action's checks. Current preview permissions and dispatch remain on their original paths. A shared permission reconciliation, per-message delivery reconciliation, and richer scheduled-run instrumentation require separate work.

## Acceptance record

| Requirement | Status | Evidence |
|---|---|---|
| Workspace and source separation | Verified | Signed-in local light desktop showed persisted queue entries, separate forecast rows, the paused client-chase switch, coverage and a recorded dispatch run. |
| Assigned-business boundaries | Verified | Six scope tests passed, including external business membership, TSP book and demo exclusion. Browser matrix across account roles remains open. |
| Independent Align registration | Not verified | Nine records and fixture adapters point to the application implementations. A full browser traversal is outstanding. |
| Missing data and timing | Not verified | Fixtures cover completed, unfinished, failed, paused, empty and unavailable states. Controlled time boundaries and eligibility changes still need testing. |
| Preview and dispatch parity, save freshness, historical payload | Not verified | Four mock-adapter tests verify scope denial, stored payload identity and forecast renderer delegation. The existing send-truthfulness and retry tests passed with mocked transport. A renderer/dispatch byte comparison and a confirmed save round trip remain open. |
| Current preservation | Not verified | The original Current render branch and controls remain in source. Signed-in appearance round trip still needs verification. |
| Theme, viewport, zoom, touch, keyboard and reduced motion | Not verified | Signed-in desktop light rendered locally. Enter opened a synthetic queued email in the sandboxed drawer with no send controls. A compact fixture container measured 537 CSS pixels with a single column and no document overflow. Dark fixture token inheritance was corrected after inspection. Final dark, responsive and assistive-technology checks remain open. |
| New dispatch, pause, cancel or retry operations | Not applicable | The first pass uses existing operations and permissions. No new operation was added. |

No live automation jobs, sends, retries or template edits were triggered during review. No schema changes, pushes or deployments.

## Second pass

- Future Glass resolves the sidebar selection and the loaded destination with the same role-aware URL resolver. The sidebar is the only destination selector. Current retains its existing in-page controls and default destination.
- Schedule keeps future queue records, past-dated pending records, undated pending records, conditional estimates and sent records distinct. Queue position is evaluated against the server snapshot. Lateness alone does not indicate failure. The observed September records are staging records with pending status, so their age is not evidence of an automation defect.
- The next configured weekday client and solicitor runs are derived from the checked-in deployment configuration with the existing run-time helper. Recorded starts and completions still come from `JobRun`. No inference is made about missed runs or individual delivery from a job finishing.
- By sale leads with properties and existing attention and coverage data. History uses stored activity and transport state. Problems combines the actionable issues with the failed/deferred email collection. Insights keeps the authoritative coverage, activity, delivery and chase metrics. Only Schedule and By sale load forecast data. Cache reuse first checks current authorised files and buyer rounds.
- Email inspection uses the same scoped loaders, saved payloads and sandbox in the wide contextual panel and compact canonical drawer. No staging edits or operational actions were exercised.
- Twelve independently registered compositions use production implementations and read-only fixture adapters. The fixture includes past-dated pending, future-dated pending, estimated and sent records.

| Acceptance item | Result | Evidence |
|---|---|---|
| Schedule boundaries, route resolution and preview scope | Verified in isolated tests | 20 tests passed across presentation, scope and preview suites. Coverage includes a September pending record, a time earlier on the same day, the exact scheduling boundary, undated records, legacy links and the role gate. |
| Type and syntax checks | Verified locally | TypeScript completed on the second-pass implementation. A source parse and diff whitespace check also passed after the later coverage and forecast refinements. |
| Signed-in five-destination navigation | Not verified | The local browser repeatedly timed out on navigation and accessibility inspection, including in a fresh tab. |
| Dark/mobile, Align render inventory, browser history and Current round trip | Not verified | Requires a responsive signed-in browser session. |
| Live preview, template-save freshness and dispatch parity | Not verified | Isolated adapter tests verify delegation and stored payload identity. A confirmed staging save or dispatch was outside this verification. |

## Canonical compliance correction

The Future Glass workspace opts into the shared graphite palette for page text and surfaces, and floating menus carry the same palette into their portals and retain the canonical translucent surface with 30px backdrop blur. The checklist filters use the ARC button and checkbox, and Align registers the production filter implementation. Email inspection still uses the existing scoped preview and sandboxed email markup.

| Acceptance item | Result | Evidence |
|---|---|---|
| Dark History filters and heading contrast | Verified | Signed-in desktop browser measured heading and filter text at #ededee and the resting filter button and unchecked checkbox at #2c2c2e. Opened the filter and dismissed it with Escape. |
| Destination rendering | Partially verified | Signed-in desktop showed By sale, Schedule and History in dark mode and Problems in light and dark. Insights did not complete rendering during the browser checks. |
| Full browser acceptance | Not verified | The full light and dark responsive matrix, Current round trip, remaining Align specimens, and assistive technology still need verification. |
| Live changes and sends | Not exercised | No template changes, sends, reschedules or automation runs were initiated. |
