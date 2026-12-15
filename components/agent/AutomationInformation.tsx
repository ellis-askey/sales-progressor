"use client";

import { useId, type RefObject } from "react";
import { ArrowsClockwise, BellRinging, CalendarBlank, CheckCircle, Chats, EnvelopeSimple, Info, LinkSimple, Scales, ShieldCheck, Storefront, Users } from "@phosphor-icons/react";
import { Button } from "@/components/arc/button/button";
import { Popover } from "@/components/ui/Popover";
import type { Example } from "@/lib/email/welcome-examples";
import {
  ENQUIRY_FIRST_CHASE_WORKING_DAYS as first,
  ENQUIRY_REPEAT_CHASE_WORKING_DAYS as repeat,
  ENQUIRY_ESCALATE_WORKING_DAYS as handover,
  ENQUIRY_TOUCH_FOLLOWUP_WORKING_DAYS as touch,
} from "@/lib/enquiries/cadence";
import "./automation-information.css";

type Step = {
  tile: typeof Users | [number, string];
  label: string;
  detail: string;
  tone?: "handover" | "confirmed";
};
type Schedule = { subtitle: string; steps: Step[]; note?: string };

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
  const id = useId();
  const title = sender ? "Sender details" : "When this sends";
  const { subtitle, steps, note } = sender ? senderDetails(sender) : schedule(example);
  return <Popover portalRef={portalRef} preset="popover" bare neutral zIndex={1800}
    placement="bottom-end" observeSize interactiveInfo restoreTriggerFocus
    trigger={open => <Button type="button" icon size="xs" variant="ghost" className="automation-info-trigger"
      aria-expanded={open} aria-label={title} aria-controls={open ? id : undefined}><Info size={16}/></Button>}>
    <section className="automation-info" data-theme={dark ? "dark" : "light"} role="region"
      aria-label={title} tabIndex={-1} id={id}>
      <header><strong>{title}</strong><p>{subtitle}</p></header>
      <ol key={example ?? sender?.from}>
        {steps.map(({ tile: Tile, label, detail, tone }, index) =>
          <li key={label}>
            <div className="auto-tile" data-tone={tone} aria-hidden={!Array.isArray(Tile)}>
              {Array.isArray(Tile)
                ? <>{!["days","min"].includes(Tile[1]) && <span>{Tile[1]}</span>}<b>{Tile[0]}</b>{["days","min"].includes(Tile[1]) && <span>{Tile[1]}</span>}</>
                : <Tile size={22}/>}
            </div>
            <div>{sender && <small>{index ? "Example & test emails" : "Live emails"}</small>}
              <strong>{label}</strong><p>{detail}</p>
            </div>
          </li>)}
      </ol>
      {note && <div className="auto-reassurance" data-info={example === "reply"}>
        {sender ? <ShieldCheck size={20}/> : example === "reply" ? <Chats size={18}/> : <CheckCircle size={18}/>}
        <span>{note}</span>
      </div>}
    </section>
  </Popover>;
}
