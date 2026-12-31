import type { Copy } from "./registry";

// Command-only, version zero. Private staging review for W112–W116.
// No prior reader copy. Registry keys, audience, routes and evidence are the
// review contract. Never insert a revision or publish instructions at build time.
export const appointmentDrafts: Record<string, Copy> = {
  "appointments.connections":{
    title:"How do I check calendars for video calls?",
    answer:"In Connections, select the calendars to check and one destination for new bookings. In the staging pilot, sign in to a test calendar and approve access. Only choose calendars you want checked.",
    video:"Use Outlook for Teams or Google Calendar for Meet. Zoom has its own connection. Automatic links must match the video service selected for the team.",
    retry:"If a connection expires, reconnect it and check the destination. Disconnecting a calendar leaves email connected.",
  },
  "appointments.invitations":{
    title:"How do I invite a client to book?",
    answer:"Choose Send booking link during the introduction or open the video icon on the client row. Invite both creates a separate invitation for each eligible client. On staging, approved test inboxes receive real emails.",
    client:"Clients choose a UK time and can add a question, move or cancel their call. Resending replaces the previous invitation. A change of recipient requires a fresh link.",
    reminders:"Follow-ups stop once booked. Your own reminder is separate from the client’s reminders. Open the outcome task after the call to record attendance or a no-show.",
    retry:"If a time disappears, pick another. If confirmation is pending, check the booking status before trying again.",
  },
  "appointments.direct": {
    title: "How do I book a video call for a client?",
    answer: "Open the video icon beside the client or choose Book now during their introduction. You can carry on taking notes. Booking leaves the introduction open.",
    book: "Choose a UK time and confirm. For manual links, check the host’s calendar and paste a Zoom, Teams or Google Meet participant link. On staging, the host’s calendar can receive a real event. Wait for confirmation before sharing a joining link.",
    change: "Open the video appointment to reschedule or cancel. Your original time stays booked until the change succeeds.",
    result: "After the call, record the date attended or choose Record no-show. You can book a fresh time after a missed call.",
    retry: "If another booking took the time, choose another. If the sale or host changed, reopen the sale and check the client before continuing.",
  },
  "appointments.availability": {
    title: "How do I set my hours for video calls?",
    answer: "Open Availability in settings. Choose your working days, then open a day to set hours and a break. Select Apply hours.",
    hours: "Set buffers, notice, your daily limit and how far ahead people can book. Add holidays or part of a day under Time off. Existing calls stay booked.",
    preview: "Check What clients see, then select Save changes. Use Calendar & video to connect an account or manage which calendars are checked. If a calendar is unavailable, clients cannot book those times.",
    retry: "If the call length is locked, your team sets it. If another edit has changed your settings, keep a copy of your changes before reloading.",
  },
  "appointments.policy": {
    title: "How do I choose appointment defaults for my team?",
    answer: "Open Appointments in settings. The introduction milestone and video appointments have separate switches. You can try the settings on a sample sale.",
    agency: "Your defaults apply to sales your agency progresses itself.",
    business: "Your team’s defaults apply to the sales you take on after handover.",
    overrides: "Choose a host, duration and video service. Staff overrides lets you allow personal call lengths separately from one-off changes. Save changes when you’re ready.",
    retry: "Manual meeting links are for direct bookings. Choose automatic links for client bookings. Staging sends real invitations only to the approved test addresses.",
  },
};
