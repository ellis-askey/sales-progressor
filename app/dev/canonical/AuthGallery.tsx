"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowCounterClockwise, CaretLeft } from "@phosphor-icons/react";
import { WarmLoginForm } from "@/components/login/WarmLoginForm";
import RegisterForm from "@/app/register/RegisterForm";
import { Arrival } from "@/components/auth/Arrival";
import { EntryGuide } from "@/components/feedback/EntryGuide";
import { Pending } from "@/components/auth/Pending";
import { WorkEmail } from "@/components/auth/WorkEmail";
import { Recovery } from "@/components/auth/Recovery";
import "./auth-gallery.css";

const person = { defaultName: "Alex Green", email: "alex@example.com" };
export const cards = [
  {
    title: "Sign in",
    states: [
      "Default",
      "Full journey",
      "Incorrect password",
      "Provider error",
      "Different method",
      "Too many attempts",
      "Connecting",
      "Connection lost",
      "Success",
      "Slow workspace",
    ],
    render: (state: string) => state === "Slow workspace" ? <Arrival state="signed" preview={state} /> : <WarmLoginForm preview={state} />,
  },
  {
    title: "Registration",
    states: [
      "Step transition",
      "Full journey",
      "Slow workspace",
      "Your details",
      "Agency",
      "Business",
      "Existing email",
      "Name unavailable",
      "Password rejected",
      "Checking password",
      "Connection lost",
      "Creating account",
      "Account created",
      "Slow connection",
      "Join request",
      "Sign-in failed",
    ],
    render: (state: string) => state === "Slow workspace" ? <Arrival state="signed" registration preview={state}/> : <RegisterForm progressorEnabled preview={state} guidance={<EntryGuide id="help.w001" copy={{
      title: "Which account should I set up?",
      answer: "Use your invitation email. Ask your administrator to invite you if you haven’t received one.",
      start: "Choose Director to manage your agency or Negotiator to work on your own sales.",
      finish: "Choose Set up a progression business on the first screen, even if you work alone.",
      retry: "If you’re unsure, check with support before creating an account.",
    }}/>} />,
  },
  {
    title: "Two-step sign-in",
    states: ["Authenticator", "Wrong code", "Backup code", "Invalid backup", "Success"],
    render: (state: string) => <WarmLoginForm preview={state} />,
  },
  {
    title: "Social registration",
    states: ["Agency", "Business", "Name missing", "Name unavailable", "Account created", "Sign-in failed"],
    render: (state: string) => (
      <RegisterForm
        progressorEnabled
        preview={state}
        oauth={{ ...person, defaultName: state === "Name missing" ? "" : person.defaultName }}
      />
    ),
  },
  {
    title: "Apple · private email",
    states: ["Address", "Code", "Wrong code", "Existing account", "Connection lost", "Verified"],
    render: (state: string) => <WorkEmail preview={state} />,
  },
  {
    title: "Agency approval",
    states: ["Pending"],
    render: () => <Pending preview agency="Pinner & Co" email={person.email} />,
  },
  {
    title: "Forgot password",
    states: ["Request", "Sent", "Resend", "Connection lost"],
    render: (state: string) => <Recovery preview={state} />,
  },
  {
    title: "Reset password",
    states: ["Reset", "Mismatch", "Password rejected", "Update failed", "Expired", "Updated"],
    render: (state: string) => <Recovery preview={state} />,
  },
];
function Specimen({ card }: { card: (typeof cards)[number] }) {
  const [state, select] = useState(card.states[0]);
  const [revision, replay] = useState(0);
  return (
    <article className="auth-sample">
      <header>
        <h2>{card.title}</h2>
        {card.states.length > 1 && (
          <select aria-label={card.title + " state"} value={state} onChange={(e) => select(e.target.value)}>
            {card.states.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        )}
        <button
          type="button"
          title="Replay"
          aria-label={"Replay " + card.title}
          onClick={() => replay((i) => i + 1)}
        >
          <ArrowCounterClockwise key={revision} size={17} />
        </button>
      </header>
      <div key={state + revision}>{card.render(state)}</div>
    </article>
  );
}
export function AuthGallery() {
  return (
    <main className="auth-gallery">
      <header>
        <Link href="/dev/canonical">
          <CaretLeft size={15} />
          Canonical
        </Link>
        <h1>Auth</h1>
        <p>Sample accounts only. No emails are sent.</p>
      </header>
      <div className="auth-grid">
        {cards.map((card) => (
          <Specimen key={card.title} card={card} />
        ))}
      </div>
    </main>
  );
}
