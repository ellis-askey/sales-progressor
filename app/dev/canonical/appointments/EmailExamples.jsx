"use client";
import { extractFirstName } from "@/lib/contacts/displayName";
import { AppointmentEmail } from "@/components/appointments/AppointmentEmail";
import { resolveStudioTheme } from "@/lib/email/email-theme-studio";
const theme = resolveStudioTheme({
  headerStyle: "gradient",
  headerColor: "#233955",
  headerColor2: "#325578",
  accentColor: "#274766",
  buttonColor: "#274766",
  headerTextColor: "#ffffff",
  logoMode: "wordmark",
  buttonFullWidth: true,
  buttonArrow: false,
  buttonFontPx: 16,
  buttonRadiusPx: 11,
  headlinePx: 26,
  padX: 22,
  cardRadiusPx: 18,
  showEyebrow: false,
  footerStyle: "none",
  headingWeightNum: 700,
  trackingEm: -0.025,
  cardShadow: "none",
});
export function EmailExamples({ side, index, onAction }) {
  const names = ["Sam Taylor", "Jo Green"];
  const name = extractFirstName(names[side]),
    word = side ? "sale" : "purchase",
    topic = side ? "the chain and when to plan your move" : "your survey and when to contact your solicitor";
  const items = [
    [
      "Invitation",
      "After introduction",
      "Choose a time to talk about 14 Alder Grove",
      "Let’s book a video call",
      `It was good to speak to you. Let’s set aside 30 minutes on Zoom to talk through the next steps in your ${word}.`,
      `We can cover ${topic}. You can add any questions when you choose a time.`,
      "Choose a time",
      "book",
    ],
    [
      "First follow-up",
      "Day 3 · Still unbooked",
      "Still looking for a time to talk?",
      "When suits you?",
      `If you’d like to talk through your ${word}, you can still book a 30-minute Zoom call with me.`,
      "If none of the times work for you, reply with a day that suits you better.",
      "See available times",
      "book",
    ],
    [
      "Final follow-up",
      "Day 6 · Still unbooked",
      "Your invitation to discuss 14 Alder Grove",
      "The invitation is still open",
      `This is my last reminder about booking a Zoom call. If you’d like to go over ${topic}, you can pick a time below.`,
      "If you’re happy for now, there’s nothing you need to do.",
      "Choose a time",
      "book",
    ],
    [
      "Confirmation",
      "When booked",
      "Your Zoom call is booked for Thursday 14 January",
      "You’re booked in",
      `I’ll see you on Zoom to discuss your ${word} of 14 Alder Grove.`,
      "When it’s time, use the button below. You can join from your phone or computer.",
      "Join Zoom",
      "join",
      1,
    ],
    [
      "Day before",
      "24 hours before",
      "Your call with Alex is tomorrow at 10:30",
      "See you tomorrow",
      `A quick reminder about our call tomorrow. We’ll talk through ${topic}.`,
      "If your plans have changed, you can choose another time below.",
      "Manage booking",
      "manage",
      1,
    ],
    [
      "One hour before",
      "60 minutes before",
      "Your Zoom call starts in an hour",
      "See you at 10:30",
      `We’re due to speak in an hour about your ${word} of 14 Alder Grove.`,
      "Use the button below to join me on Zoom when you’re ready.",
      "Join Zoom",
      "join",
      1,
    ],
    [
      "Rescheduled",
      "When the time changes",
      "New time for your call about 14 Alder Grove",
      "Your call has moved",
      "We’ve moved your Zoom call to Friday. This replaces our call on Thursday 14 January at 10:30.",
      "Please use the link in this email to join at the new time.",
      "Join Zoom",
      "join",
      2,
    ],
    [
      "Cancelled",
      "When cancelled",
      "Your Zoom call on 14 January is cancelled",
      "Your call is cancelled",
      "Our call on Thursday 14 January at 10:30 has been cancelled. You won’t get any more reminders for that time.",
      `If you’d still like to talk about your ${word}, choose another time below.`,
      "Book another time",
      "book",
    ],
    [
      "Missed call",
      "After a recorded no-show",
      "Would another time suit you?",
      "Let’s find another time",
      "Sorry we missed each other today. You can choose another time for our Zoom call below.",
      "If you’d prefer a phone call, reply and let me know.",
      "Choose another time",
      "book",
    ],
    [
      "After the call",
      "Optional · Agent reviewed",
      "Our next steps for 14 Alder Grove",
      "Thanks for your time",
      `It was good to talk about your ${word} today. Here’s what we agreed.`,
      side
        ? "I’ll check the chain with the other agents and get back to you on Monday. Please wait for a confirmed date before booking removals."
        : "I’ll check when the seller can give your surveyor access. Please let me know once you’ve chosen a surveyor.",
      "Reply to Alex",
      "reply",
    ],
  ];
  const [, , subject, headline, p1, p2, cta, action, slot] = items[index];
  const moved = slot === 2;
  const date = moved ? "Friday 15 January 2027" : "Thursday 14 January 2027",
    time = moved ? "14:00 – 14:30" : "10:30 – 11:00";
  return (
    <AppointmentEmail
      subject={subject}
      to={name.toLowerCase() + "@example.invalid"}
      from="alex@example.invalid"
      message={{
        theme,
        agency: "Alder & Co",
        host: "Alex Morgan",
        name,
        address: "14 Alder Grove · Bristol, BS9 3PL",
        headline,
        message: p1,
        detail: p2,
        cta,
        url: "#" + action,
        manage: slot && action !== "manage" ? "#manage" : undefined,
        slot: slot ? date + " · " + time + " UK time" : undefined,
        medium: "Zoom",
      }}
      onAction={onAction}
    />
  );
}
