"use client";

import { type RefObject } from "react";
import { ArrowsClockwise, BellRinging, CalendarBlank, CheckCircle, Chats, EnvelopeSimple, LinkSimple, Scales, ShieldCheck, Storefront, Users } from "@phosphor-icons/react";
import { InformationSteps, type InformationContent as Schedule } from "@/components/ui/InformationSteps";
import type { Example } from "@/lib/email/welcome-examples";
import {
  ENQUIRY_FIRST_CHASE_WORKING_DAYS as first,
  ENQUIRY_REPEAT_CHASE_WORKING_DAYS as repeat,
  ENQUIRY_ESCALATE_WORKING_DAYS as handover,
  ENQUIRY_TOUCH_FOLLOWUP_WORKING_DAYS as touch,
} from "@/lib/enquiries/cadence";

// Presentation only. Keep the two audience variants on the same schedule.
function schedule(example: Example): Schedule {
  switch (example) {
    case "buyer":
    case "seller":
      return {
        subtitle: "For outstanding steps in the " + example + "’s portal.",
        steps: [
          { tile: BellRinging, label: "When a step is due", detail: "We ask the " + example + " to confirm it in their portal." },
          { tile: ArrowsClockwise, label: "Follow up if unanswered", detail: "The interval depends on the step. A response pauses reminders." },
          { tile: [14, "days"], tone: "handover", label: "Back to you", detail: "After 14 days without progress or when the final response window closes, whichever comes first." },
        ],
        note: "Confirmation ends reminders for that step.",
      };
    case "solicitor":
      return {
        subtitle: "Milestone checks for the solicitor.",
        steps: [
          { tile: Scales, label: "One request", detail: "We group outstanding steps for the solicitor to confirm." },
          { tile: ArrowsClockwise, label: "Follow up on working days", detail: "Each step has its own interval. Confirmed steps drop out." },
          { tile: Users, tone: "handover", label: "Back to you", detail: "If the final reminder goes unanswered for another full interval." },
        ],
      };
    case "raiseBuyer":
    case "raise":
      return {
        subtitle: "Working days from the date searches were ordered.",
        steps: [
          { tile: [7, "Day"], label: "Check with the buyer", detail: "We ask if their solicitor has raised enquiries." },
          { tile: [10, "Day"], label: "Ask the buyer’s solicitor", detail: "We follow up if we still need confirmation." },
          { tile: [13, "Day"], tone: "handover", label: "Back to you", detail: "If still outstanding, we stop chasing and flag the sale for you." },
        ],
        note: "A promised date pauses follow-ups and handover until then. Confirmation stops the reminders.",
      };
    case "reply":
      return {
        subtitle: "Working days since enquiries opened or last progressed.",
        steps: [
          { tile: [first, "After"], label: "First chase", detail: "We contact the solicitor who owes replies." },
          { tile: [repeat, "Every"], label: "Further chases", detail: "We wait another " + repeat + " working days after each chase." },
          { tile: [handover, "Day"], tone: "handover", label: "Back to you", detail: "Without progress, automatic chases stop and we flag the sale." },
        ],
        note: "After contact without a reply, we follow up " + touch + " working days later. The handover date stays the same.",
      };
    case "weeklyBuyer":
    case "weeklySeller":
      return {
        subtitle: "A weekly update for eligible " + (example === "weeklyBuyer" ? "buyers" : "sellers") + " on active sales.",
        steps: [
          { tile: CalendarBlank, label: "Once a week", detail: "We share progress and explain what happens next." },
          { tile: [7, "days"], label: "Skip recent updates", detail: "We skip sales with an outgoing update in the past 7 days." },
        ],
        note: "Paused and unsubscribed clients are excluded.",
      };
    case "chain":
      return {
        subtitle: "Triggered by progress on a connected sale.",
        steps: [
          { tile: CheckCircle, tone: "confirmed", label: "A relevant step is confirmed", detail: "We start collecting changes for the connected agent." },
          { tile: [10, "min"], label: "Group changes together", detail: "We combine confirmations during this window." },
          { tile: LinkSimple, label: "One chain update", detail: "Connected agents receive the update. No repeat chase or escalation." },
        ],
      };
  }
}

export type SenderContext = {
  business: boolean;
  from: string;
  // A business onboarding example has no client file. Never infer live configuration from it.
  clientSender?: "configured" | "unconfigured";
};

function senderDetails({ business, from, clientSender }: SenderContext): Schedule {
  const platform = /updates@thesalesprogressor\.co\.uk>?$/i.test(from);
  const details = business
    ? clientSender === "configured"
      ? "We use the eligible agency address and any branding the agency has set."
      : clientSender === "unconfigured"
        ? "Without an eligible agency address, Sales Progressor sends the email. Your theme fills in for missing agency styling."
        : "We use an eligible agency address or the Sales Progressor address. Agency branding takes priority over your theme."
    : platform
      ? "Sales Progressor supplies the sending address. Your agency name and available branding still identify you."
      : "We use your agency’s eligible sender and branding. The address can vary by sale.";
  return {
    subtitle: "How your business appears to recipients.",
    steps: [
      { tile: Storefront, label: business ? "Client agency" : from, detail: details },
      { tile: EnvelopeSimple, label: "Sales Progressor", detail: "Tests use the platform sender and sample details. Links in examples and tests are disabled." },
    ],
    note: "Test emails only go to your verified account email address.",
  };
}

type Props = {
  dark: boolean;
  portalRef?: RefObject<HTMLElement | null>;
} & ({ example: Example; sender?: never } | { sender: SenderContext; example?: never });

export function AutomationInformation({ example, sender, dark, portalRef }: Props) {
  const content = sender ? senderDetails(sender) : schedule(example);
  return <InformationSteps {...content} dark={dark} portalRef={portalRef}
    title={sender ? "Sender details" : "When this sends"} contentKey={example ?? sender?.from}
    steps={sender ? content.steps.map((step, index) => ({
      ...step, caption: index ? "Example & test emails" : "Live emails",
    })) : content.steps}
    informative={example === "reply"} noteSize={sender ? 20 : 18}
    noteIcon={sender ? ShieldCheck : example === "reply" ? Chats : undefined}
  />;
}
