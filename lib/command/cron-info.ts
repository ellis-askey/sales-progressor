// Plain-English descriptions + grouping for the scheduled jobs on the System
// status page. Keyed by the job name (the last segment of the cron path in
// vercel.json). Keep each description to one jargon-free sentence a founder
// would understand. If a job is added to vercel.json without an entry here, the
// page falls back to the raw name with no description.

export type CronGroup =
  | "Analytics & insights"
  | "Chasing & reminders"
  | "Emails & digests"
  | "Billing & payments"
  | "Growth & prospects"
  | "Content & marketing"
  | "Housekeeping & safety nets"
  | "Integrations";

export const CRON_GROUP_ORDER: CronGroup[] = [
  "Chasing & reminders",
  "Emails & digests",
  "Billing & payments",
  "Growth & prospects",
  "Analytics & insights",
  "Content & marketing",
  "Housekeeping & safety nets",
  "Integrations",
];

export type CronInfo = { label: string; desc: string; group: CronGroup };

export const CRON_INFO: Record<string, CronInfo> = {
  // Chasing & reminders
  run:                   { label: "Reminder engine",        group: "Chasing & reminders", desc: "Sends staff their due task and follow-up reminders each morning." },
  "enquiries-chase":     { label: "Enquiries reply chase",  group: "Chasing & reminders", desc: "Weekdays: chases whoever owes a reply on open enquiries, escalating after three weeks of silence." },
  "enquiries-raise-chase": { label: "Enquiries raise chase", group: "Chasing & reminders", desc: "Weekdays: nudges the buyer's side to actually raise their enquiries, escalating to staff if slow." },
  "client-chase":        { label: "Client chase",           group: "Chasing & reminders", desc: "Daily: queues chase emails to clients who owe information, escalating after repeated silence." },
  "solicitor-chase":     { label: "Solicitor chase",        group: "Chasing & reminders", desc: "Weekdays: reminds solicitors to confirm overdue steps, escalating to the assigned agent if ignored." },
  "chain-invite-nudge":  { label: "Chain-invite nudge",     group: "Chasing & reminders", desc: "Weekday mornings: a one-time reminder to chain members who got an invite but never opened it." },

  // Emails & digests
  "morning-digest":      { label: "Agent morning digest",   group: "Emails & digests", desc: "Weekday mornings: emails staff their daily summary and alerts owners about upcoming exchanges and expiring mortgage offers." },
  "agent-weekly-brief":  { label: "Agent weekly brief",     group: "Emails & digests", desc: "Mondays: emails each branch a summary of the past week's progress." },
  "client-weekly-update": { label: "Client weekly update",  group: "Emails & digests", desc: "Saturdays: emails clients a weekly update on how their sale or purchase is going." },
  "retention-sweep":     { label: "Retention emails",       group: "Emails & digests", desc: "Daily: sends follow-up emails to eligible dormant or past contacts." },
  "send-milestone-digests": { label: "Milestone digests",  group: "Emails & digests", desc: "Every few minutes: sends milestone-update emails, bundling several updates to one person into one email." },
  "exchange-day-emails": { label: "Exchange-day emails",    group: "Emails & digests", desc: "Every 15 minutes on workdays: sends the timed exchange-day emails to solicitors and clients." },
  "drain-outbound-email": { label: "Outbound email sender", group: "Emails & digests", desc: "Hourly: actually sends the queued emails that were scheduled and are now due." },
  "drain-chain-neighbour-updates": { label: "Chain update emails", group: "Emails & digests", desc: "Every 10 minutes: sends batched update emails to neighbours in a chain about recent confirmations." },
  "drain-withdrawal-notifications": { label: "Withdrawal notices", group: "Emails & digests", desc: "Hourly backstop: sends any chain-collapse notifications that failed, and nudges agents waiting too long." },

  // Billing & payments
  "accrue-invoices":     { label: "Invoice accrual",        group: "Billing & payments", desc: "Daily: adds this month's exchange charges to each agency's running invoice." },
  "issue-invoices":      { label: "Monthly invoicing",      group: "Billing & payments", desc: "First of the month: finalises the previous month's invoices and charges agencies via Stripe." },
  "check-failed-payments": { label: "Failed-payment check", group: "Billing & payments", desc: "Daily: blocks new file creation for agencies whose payment failed and stayed unpaid past a seven-day grace." },
  "business-billing":    { label: "Business billing",       group: "Billing & payments", desc: "Daily: reconciles each progression business's subscription seats, pushes accrued £5-per-sale charges onto the next invoice, and blocks businesses 7+ days past a failed payment. No-op until collection is switched on." },

  // Analytics & insights
  "rollup-metrics":      { label: "Metrics rollup",         group: "Analytics & insights", desc: "Nightly: crunches yesterday's numbers and recent weekly figures into the reporting dashboards." },
  signals:               { label: "Signal detectors",      group: "Analytics & insights", desc: "Nightly: runs detectors that spot notable trends and events for the briefings." },
  "daily-brief":         { label: "Daily brief",            group: "Analytics & insights", desc: "Each morning: generates the daily insights brief from the freshly detected signals." },
  "weekly-review":       { label: "Weekly review",          group: "Analytics & insights", desc: "Mondays: generates the weekly performance review summary." },
  "detect-problems":     { label: "Problem detection",      group: "Analytics & insights", desc: "Nightly: scans all live files for warning signs and flags at-risk sales for staff." },
  "medians-ready-check": { label: "Timing-data check",      group: "Analytics & insights", desc: "Daily: checks if enough real completion data has built up, then suggests updated timing estimates." },
  "backfill-mode-profile": { label: "Mode-profile backfill", group: "Analytics & insights", desc: "Fills in missing agency profile data so newer features have what they need." },

  // Housekeeping & safety nets
  "completion-safety-net": { label: "Completion safety net", group: "Housekeeping & safety nets", desc: "Nightly safety check: marks any finished sale still wrongly showing as active as completed." },
  "check-domains":       { label: "Email domain check",     group: "Housekeeping & safety nets", desc: "Nightly: verifies each agency's email-sending domain still works and warns them if it broke." },
  "quote-requests-maintenance": { label: "Quote-request upkeep", group: "Housekeeping & safety nets", desc: "Nightly: expires old unanswered quote requests and wipes personal details from ones over a year old." },
  "data-retention":      { label: "Data retention",         group: "Housekeeping & safety nets", desc: "Weekly: anonymises personal details of long-inactive users to comply with data-protection rules." },
  "file-time-close":     { label: "File-timer cleanup",     group: "Housekeeping & safety nets", desc: "Closes staff file-viewing timers left open when a browser dropped, saving the real time spent." },
  "portal-time-close":   { label: "Portal-timer cleanup",   group: "Housekeeping & safety nets", desc: "Closes client portal-viewing timers abandoned without a clean exit, saving the real time spent." },
  "demo-cleanup":        { label: "Demo cleanup",           group: "Housekeeping & safety nets", desc: "Deletes expired demo sample sales about a week after they were created." },

  // Integrations
  "outlook-sync":        { label: "Outlook sync",           group: "Integrations", desc: "Hourly on workdays: pulls in connected Outlook mailboxes so email replies attach to the right file." },
  "whatsapp-promises":   { label: "WhatsApp promises",      group: "Integrations", desc: "Every half hour on workdays: fires reminders for promises spotted in captured WhatsApp messages." },
  "whatsapp-cloud-health": { label: "WhatsApp watchdog",    group: "Integrations", desc: "Twice daily: checks the WhatsApp bridge and business numbers for silence, expiring tokens or failed sends, and emails an alert." },

  // Growth & prospects
  "prospect-import-drain": { label: "Prospect import drain", group: "Growth & prospects", desc: "Every 10 minutes: works through the queue of prospect research imports." },
  "prospect-flow-tick":  { label: "Prospect flow tick",     group: "Growth & prospects", desc: "Weekday mornings: advances prospect outreach sequences to their next due step." },
  "prospect-followup-digest": { label: "Prospect follow-up digest", group: "Growth & prospects", desc: "Weekday mornings: emails the list of prospect follow-ups due today." },
  "outreach-send":       { label: "Outreach sender",        group: "Growth & prospects", desc: "Every 20 minutes in working hours: sends due cold-outreach emails within the warm-up cap. Dormant until outreach is switched on." },

  // Content & marketing (on-demand routes live here too)
  "content-batch":       { label: "Content batch email",    group: "Content & marketing", desc: "On demand: emails the day's approved social drafts as one batch to post." },
  "content-inbox":       { label: "Content inbox refresh",  group: "Content & marketing", desc: "On demand: refreshes the content idea inbox from signals, topics and saved thoughts." },
  "content-schedule-reminder": { label: "Posting reminder", group: "Content & marketing", desc: "On demand: emails a digest of posts scheduled to publish today." },
  "content-topics":      { label: "Topic generator",        group: "Content & marketing", desc: "On demand: turns the week's real platform activity into suggested content topics." },

  // Remaining scheduled jobs that previously fell back to a raw name
  "booking-morning":     { label: "Booking reminders",      group: "Emails & digests", desc: "Weekday mornings: sends the day's booking reminder emails." },
  "invoice-completion-reminders": { label: "Completion-invoice nudges", group: "Billing & payments", desc: "Daily: nudges progression businesses about client invoices due at completion." },
  "business-client-invoices": { label: "Business client invoicing", group: "Billing & payments", desc: "First of the month: builds and emails each progression business's client invoices." },
  "area-sales-warm":     { label: "Area-sales cache warm",  group: "Housekeeping & safety nets", desc: "Nightly: pre-computes local sold-price comparables so pages load instantly." },
  "reconcile-milestone-states": { label: "Milestone reconciler", group: "Housekeeping & safety nets", desc: "Nightly: repairs any milestone left in a drifted or inconsistent state." },
  "draft-sales-cleanup": { label: "Draft-sale cleanup",     group: "Housekeeping & safety nets", desc: "Nightly: removes stale never-finished draft sales." },
  "risk-history":        { label: "Risk history snapshot",  group: "Analytics & insights", desc: "Nightly: records each live file's risk level so trends can be charted." },
  "platform-update-drafts": { label: "What's-new drafter",  group: "Content & marketing", desc: "Every 15 minutes: drafts customer-facing 'what's new' notes from newly deployed releases. Never publishes anything itself." },
  "expire-join-requests": { label: "Join-request expiry",   group: "Housekeeping & safety nets", desc: "Daily: expires stale requests to join an agency." },
  "todo-reminders":      { label: "To-do reminders",        group: "Chasing & reminders", desc: "Every 5 minutes: delivers due Boardwalk to-do reminders in-app and by email." },
  "refresh-bank-holidays": { label: "Bank-holiday refresh", group: "Housekeeping & safety nets", desc: "Mondays: refreshes the UK bank-holiday list used for working-day maths." },
  "support-drafts":      { label: "Support reply drafts",   group: "Chasing & reminders", desc: "Every 2 minutes: prepares a suggested reply for support conversations waiting on us, so one is ready to review — a person always edits and sends it." },
  "exceptions-reconcile": { label: "Exceptions reconciler", group: "Housekeeping & safety nets", desc: "Every 5 minutes: records operational problems into the persistent exceptions ledger so each one keeps its history, notes and an honest resolved-or-not status." },
};

export function cronInfo(name: string): CronInfo {
  return CRON_INFO[name] ?? { label: name, desc: "", group: "Housekeeping & safety nets" };
}
