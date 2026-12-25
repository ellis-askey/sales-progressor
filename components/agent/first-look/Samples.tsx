"use client";
import { extractFirstName } from "@/lib/contacts/displayName";
import { useState } from "react";
import {
  CaretLeft,
  CaretRight,
  Check,
  Clock,
  EnvelopeSimple,
} from "@phosphor-icons/react";
import { SnoozeMenu } from "@/components/reminders/SnoozeMenu";
import { AgentTextarea } from "@/components/ui/AgentTextarea";
import { DateField } from "@/components/ui/DateField";
import { display, today } from "@/components/focus/client-care/care";
import { reminderWakeTime } from "@/lib/reminders/snooze-time";
import { Home, homes, Main, useNotice, useReceipt } from "./shared";
function Contact({ index }: { index: number }) {
  return (
    <div className="fl-row fl-client">
      <span className={"fl-face " + (index === 1 ? "seller" : "")}>
        {homes[index][3]}
      </span>
      <div>
        <strong>{homes[index][2]}</strong>
        <small>{index === 1 ? "Seller" : "Buyer"}</small>
      </div>
    </div>
  );
}
const activity = [
  [
    "Mortgage application submitted",
    "Offer expected",
    "Mortgage offer received",
  ],
  ["Seller instructed solicitor", "Draft pack expected", "Contract pack sent"],
  ["Searches ordered", "Results expected", "Searches returned"],
];
function Trail({
  index,
  resolved,
  confirmed,
}: {
  index: number;
  resolved: boolean;
  confirmed: string;
}) {
  return (
    <div className="fl-trail">
      {[activity[index][0], activity[index][resolved ? 2 : 1]].map(
        (event, i) => (
          <div key={event} className={i && !resolved ? "fl-due" : ""}>
            <span>{i && !resolved ? <Clock /> : <Check weight="bold" />}</span>
            <div>{event}</div>
            <small>
              {i ? (resolved ? display(confirmed) : "11 Dec") : "3 Dec"}
            </small>
          </div>
        ),
      )}
    </div>
  );
}
function Sample({ index }: { index: number }) {
  const notify = useNotice();
  const [mode, set] = useState("");
  const [line, , person, , step] = homes[index];
  const [note, write] = useState(
    "Hi " +
      extractFirstName(person) +
      ",\n\nCould you send an update on the " +
      step.toLowerCase() +
      " for " +
      line +
      "?",
  );
  const [result, setResult] = useState("");
  const [receipt, record] = useReceipt(index);
  const [date, choose] = useState(receipt || today);
  const done = receipt ? "Step confirmed" : result;
  const reset = () => {
    record("");
    setResult("");
  };
  function finish(message: string) {
    if (mode === "Confirm") record(date);
    else setResult(message);
    set("");
    notify(message, reset);
  }
  return (
    <div className="fl-in fl-stack">
      <div className="fl-between">
        <Home index={index} />
        <span className={"fl-status " + (done ? "fl-resolved" : "fl-late")}>
          {done || "Overdue"}
        </span>
      </div>
      {mode ? (
        <form
          className="fl-tray fl-stack fl-in"
          data-confirm={mode === "Confirm" || undefined}
          onSubmit={(e) => {
            e.preventDefault();
            finish(mode === "Confirm" ? "Step confirmed" : "Chase simulated");
          }}
        >
          {mode === "Confirm" ? (
            <>
              <strong>{activity[index][2]}</strong>
              <small>
                Confirming this step clears the example reminder for {line}.
              </small>
              <label>
                Confirmation date
                <DateField
                  className="agent-input"
                  value={date}
                  onChange={(e) => choose(e.target.value)}
                  min="2026-12-03"
                  max={today}
                />
              </label>
            </>
          ) : (
            <>
              <Contact index={index} />
              <label>
                Email to {person}
                <AgentTextarea resizable
                  rows={4}
                  value={note}
                  onChange={(e) => write(e.target.value)}
                />
              </label>
            </>
          )}
          <div className="fl-actions">
            <button type="button" onClick={() => set("")}>
              Cancel
            </button>
            <Main
              disabled={
                mode === "Confirm"
                  ? date < "2026-12-03" || date > today
                  : !note.trim()
              }
            >
              {mode === "Confirm" ? "Confirm step" : "Simulate send"}
            </Main>
          </div>
        </form>
      ) : (
        <>
          <div className="fl-tray">
            <div className="fl-between">
              <strong>{step}</strong>
              <small>{person}</small>
            </div>
            <Trail
              confirmed={receipt || date}
              index={index}
              resolved={!!receipt}
            />
          </div>
          {!done ? (
            <div className="fl-actions">
              <SnoozeMenu
                variant="hub-icon"
                onConfirm={(choice) =>
                  finish(
                    "Snoozed to " +
                      reminderWakeTime(choice).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        timeZone: "Europe/London",
                      }),
                  )
                }
              />
              <button className="fl-soft" onClick={() => set("Chase")}>
                <EnvelopeSimple />
                Chase
              </button>
              <button onClick={() => set("Confirm")}>
                <Check />
                Confirm
              </button>
            </div>
          ) : (
            <div className="fl-between fl-in">
              <small>
                {receipt
                  ? "No further chase needed."
                  : done === "Chase simulated"
                    ? "Example only. No email sent."
                    : "Removed from today’s reminders."}
              </small>
              <button
                onClick={() => {
                  reset();
                  notify("Example restored");
                }}
              >
                Restore example
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
export function Examples({ actions }: { actions?: React.ReactNode }) {
  const [index, select] = useState(0);
  return (
    <div className="fl-panel">
      <div className="fl-between">
        <strong>Reminders</strong>
        <div className="fl-row"><span className="fl-tag">Example {index + 1} of 3</span>{actions}</div>
      </div>
      {homes.map(([name], i) => (
        <div className="fl-slide" key={name} hidden={index !== i}>
          <Sample index={i} />
        </div>
      ))}
      <div className="fl-bottom">
        <button
          className="hw-icbtn hw-action-circle"
          aria-label="Previous example"
          onClick={() => select((index + 2) % 3)}
        >
          <CaretLeft />
        </button>
        <div className="fl-dots">
          {homes.map(([name], i) => (
            <button
              key={name}
              aria-label={name}
              aria-pressed={index === i}
              onClick={() => select(i)}
            />
          ))}
        </div>
        <button
          className="hw-icbtn hw-action-circle"
          aria-label="Next example"
          onClick={() => select((index + 1) % 3)}
        >
          <CaretRight />
        </button>
      </div>
    </div>
  );
}
