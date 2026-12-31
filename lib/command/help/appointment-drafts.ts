import type { Copy } from "./registry";

// Command-only, version zero. Both are new workflows in the dark Phase 3 build.
// No prior reader copy. Registry keys, audience, routes and evidence are the
// review contract. Never insert a revision or publish instructions at build time.
export const appointmentDrafts: Record<string, Copy> = {
  "appointments.availability": {
    title: "How do I set my hours for video calls?",
    answer: "Open Availability in settings. Choose your working days, then open a day to set hours and a break. Select Apply hours.",
    hours: "Set buffers, notice, your daily limit and how far ahead people can book. Add holidays or part of a day under Time off. Existing calls stay booked.",
    preview: "Check What clients see, then select Save changes. Only your TSP schedule is checked. Calendar connections and invitations are off during this preview.",
    retry: "If the call length is locked, your team sets it. If another edit has changed your settings, keep a copy of your changes before reloading.",
  },
  "appointments.policy": {
    title: "How do I choose appointment defaults for my team?",
    answer: "Open Appointments in settings. The introduction milestone and video appointments have separate switches. You can try the settings on a sample sale.",
    agency: "Your defaults apply to sales your agency progresses itself.",
    business: "Your team’s defaults apply to the sales you take on after handover.",
    overrides: "Choose a host, duration and video service. Staff overrides lets you allow personal call lengths separately from one-off changes. Save changes when you’re ready.",
    retry: "Manual meeting links are for direct bookings. During this preview, saving settings sends no invitations and creates no meetings.",
  },
};
