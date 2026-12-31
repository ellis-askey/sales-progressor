import type { CanonicalComponent } from "../discovery";
import { sections } from "./examples";

// Settings and the local direct workflow have destinations. Fixtures remain isolated.
const modules: Record<string, [string, string]> = {
  sale: ["Appointment.tsx", "AgentExamples"],
  booking: ["ClientBooking.tsx", "ClientExamples"],
  portal: ["ClientPortal.tsx", "ClientExamples"],
  availability: ["Settings.jsx", "SettingsExamples"],
  appointments: ["Settings.jsx", "SettingsExamples"],
  connections: ["Settings.jsx", "SettingsExamples"],
  hub: ["Diary.tsx", "AgentExamples"],
  emails: ["AppointmentEmail.tsx", "EmailExamples"],
  exceptions: ["ClientBooking.tsx", "ClientExamples"],
};
const shared: Record<string, string> = {
  ContactRow: "components/contacts/ContactsSection.tsx",
  MilestoneRow: "components/milestones/MilestoneRow.tsx",
  ActivityTimeline: "components/activity/ActivityTimeline.tsx",
  ActivityNotesCard: "components/transaction/ActivityNotesCard.tsx",
  AddressCard: "components/verified-emails/AddressCard.tsx",
  FutureGlassTodo: "components/todos/FutureGlassTodo.tsx",
  AppointmentDrawer: "components/appointments/Appointment.tsx",
  IntroCallDrawer: "components/transaction/IntroCallDrawer.tsx",
  ConnectionsMatrix: "components/account/ConnectionsMatrix.tsx",
};
const dependencies: Record<string, string[]> = {
  IntroCallDrawer: ["appointment-intro-offer", "shared-action-buttons"],
  AppointmentDrawer: [
    "shared-action-buttons",
    "hub-operational-accordion",
    "shared-date-field",
    "shared-single-line-input",
    "shared-resizable-textarea",
    "contact-avatar",
  ],
  MilestoneRow: ["appointment-contact-action", "shared-action-buttons", "appointment-skipped-introduction"],
  ContactRow: ["contact-avatar", "shared-popover", "shared-comms-button", "appointment-contact-action", "appointment-contact-date"],
  ActivityTimeline: ["shared-popover", "shared-action-buttons"],
  ActivityNotesCard: ["sale-activity-history"],
  AppointmentUpdate: ["portal-latest-updates-card"],
  AddressCard: ["shared-action-buttons"],
  BookingHost: ["contact-avatar"],
  BookingReview: ["shared-resizable-textarea"],
  BookingResult: ["calendar-date-tile", "hub-operational-accordion", "shared-action-buttons"],
  BookingNotice: ["calendar-date-tile", "shared-action-buttons"],
  WeeklyHours: [
    "shared-future-glass-switch",
    "shared-checkbox",
    "shared-action-buttons",
    "shared-single-line-input",
  ],
  TimeOff: [
    "shared-date-field",
    "shared-future-glass-switch",
    "shared-action-buttons",
    "shared-single-line-input",
  ],
  AppointmentPolicy: ["shared-future-glass-switch"],
  AvailabilityPreview: ["shared-date-field", "shared-action-buttons", "booking-available-times"],
  CalendarSummary: ["shared-action-buttons"],
  SettingsActions: ["shared-action-buttons", "client-feedback", "booking-available-times", "booking-booking-review"],
  AppointmentDefaults: ["shared-action-buttons"],
  InvitationRules: ["client-glass-tabs"],
  FollowUpRules: ["shared-future-glass-switch"],
  StaffOverrides: ["shared-future-glass-switch"],
  PortalVisibility: ["shared-future-glass-switch"],
  ProviderSettings: ["shared-action-buttons", "shared-checkbox"],
  FutureGlassTodo: ["todo-card-collection", "todo-view-tabs", "shared-checkbox"],
  AppointmentDiary: ["hub-card-diary", "shared-action-buttons"],
  AppointmentReminders: ["reminders-property-header", "reminders-expanded-row", "contact-avatar", "shared-action-buttons"],
  AppointmentCalendar: ["completion-schedule-board"],
};

export const appointmentEntries: Record<string, CanonicalComponent> = Object.fromEntries(
  sections.flatMap(({ page, cards, label }) => {
    const [file, adapter] = modules[page];
    const renderedIn = "app/dev/canonical/appointments/" + adapter + ".jsx";
    return cards.map(({ id, renderer, title, options }) => [
      id,
      {
        source: shared[renderer] ?? "components/appointments/" + file,
        exportName: renderer,
        variants: [label + " · " + title],
        states: options,
        ruleIds: ["contract.components", "contract.interaction", "contract.motion"],
        dependencies: dependencies[renderer] ?? [],
        applicability: "future-glass",
        replacementGuidance:
          "Use this renderer in the destination layout. Keep sample actions and identities in Canonical.",
        gallery: true,
        composition: {
          page: "appointments",
          consumer: page === "availability" || page === "appointments"
            ? "components/appointments/AppointmentSettings.jsx"
            : renderer === "AppointmentDrawer" || renderer === "IntroCallDrawer"
            ? "components/appointments/DirectBooking.tsx"
            : renderer === "AppointmentDiary" && id === "hub-today-s-diary"
            ? "app/agent/hub/workspace/HubWorkspaceLive.tsx"
            : shared[renderer] ?? "app/dev/canonical/appointments/AppointmentGallery.tsx",
          renderedIn,
          fixture: { source: renderedIn, exportName: adapter },
        },
      } satisfies CanonicalComponent,
    ]);
  }),
);

appointmentEntries["appointment-skipped-introduction"] = {
  source: "components/milestones/NotRequiredRow.tsx",
  exportName: "NotRequiredRow",
  variants: ["Introduction call · Skipped"],
  states: ["Skipped · Vendor", "Skipped · Purchaser", "Reinstated"],
  dependencies: ["shared-action-buttons"],
  ruleIds: ["contract.components", "contract.interaction"],
  applicability: "future-glass",
  replacementGuidance: "Use the skipped step’s own restore action in sale-introduction-milestone. Keep the video appointment unchanged.",
  gallery: false,
};

appointmentEntries["shared-comms-button"] = {
  source: "components/ui/CommsButton.tsx",
  exportName: "CommsButton",
  variants: ["Labelled", "Compact", "Compact glass", "Glass menu trigger"],
  states: ["Rest", "Hover", "Keyboard focus", "Pressed", "Menu open", "Disabled", "Reduced motion", "Without WebGL"],
  dependencies: ["shared-action-glass-layer"],
  ruleIds: ["contract.components", "contract.iconography", "contract.interaction", "contract.motion"],
  applicability: "future-glass",
  replacementGuidance:
    "Use the opt-in compact glass variant for the appointment contact actions. Preserve existing callers until approved.",
  gallery: false,
};

appointmentEntries["shared-action-glass-layer"] = {
  source: "components/futureglass/liquid-glass/glass-layer.tsx",
  exportName: "GlassLayer",
  variants: ["Clear hover lens on a stationary button"],
  states: ["Hover", "Pressed", "Reduced motion", "Without WebGL"],
  dependencies: [],
  ruleIds: ["contract.components", "contract.motion"],
  applicability: "future-glass",
  replacementGuidance: "Apply the shared spring to the lens inside the control. Keep the Hub bevel as its fallback.",
  gallery: false,
};

appointmentEntries["appointment-intro-offer"] = {
  source: "components/appointments/Appointment.tsx",
  exportName: "IntroAppointment",
  variants: ["Offer during an introduction", "Choose time", "Booking link sent", "Booked"],
  states: ["Not invited", "Awaiting booking", "Appointment booked", "No times available", "Manual joining link", "New purchaser"],
  dependencies: ["shared-action-buttons", "shared-single-line-input"],
  ruleIds: ["contract.components", "contract.interaction", "contract.motion"],
  applicability: "future-glass",
  replacementGuidance: "Render in sale-introduction-notes. Keep the introduction independent of booking a follow-up.",
  gallery: false,
};

appointmentEntries["appointment-contact-action"] = {
  source: "components/appointments/Appointment.tsx",
  exportName: "AppointmentContactAction",
  variants: ["Contact row video action", "Introduction milestone video action"],
  states: [
    "Not invited", "Awaiting booking", "Appointment booked", "Outcome required",
    "Completed", "Cancelled", "No-show", "Not required", "Hover", "Keyboard focus",
  ],
  dependencies: ["shared-popover", "shared-comms-button"],
  ruleIds: ["contract.components", "contract.iconography", "contract.colour", "contract.interaction"],
  applicability: "future-glass",
  replacementGuidance:
    "Use the same state-specific camera, accessible name and tooltip in the contact and milestone actions. Only Canonical supplies appointment data during UI review.",
  gallery: false,
};

appointmentEntries["appointment-contact-date"] = {
  source: "components/appointments/Appointment.tsx",
  exportName: "AppointmentContactDate",
  variants: ["Contact row booked time"],
  states: ["Scheduled", "Not booked", "Rescheduled", "Cancelled"],
  ruleIds: ["contract.components"],
  dependencies: [],
  applicability: "future-glass",
  replacementGuidance: "Use in the contact detail slot. Only confirmed, upcoming bookings show a scheduled time.",
  gallery: false,
};

appointmentEntries["portal-latest-updates-card"] = {
  source: "components/portal/PortalLatestUpdates.tsx",
  exportName: "PortalLatestUpdates",
  variants: ["Portal overview"],
  states: ["Read", "Unread", "Single update", "Multiple updates"],
  ruleIds: ["contract.components"],
  dependencies: [],
  applicability: "future-glass",
  replacementGuidance: "Keep the portal overview and appointment preview on the same Latest updates renderer.",
  gallery: false,
};
