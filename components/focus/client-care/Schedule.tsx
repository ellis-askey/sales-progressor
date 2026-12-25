"use client";
import { useRef, useState } from "react";
import { Plus, Minus } from "@phosphor-icons/react";
import { GlassTabs } from "@/app/dev/futureglass/liquid-glass";
import { DayRange } from "./DayRange";
import { after as add, display as formatDay } from "./care";
import { Button as ScheduleButton } from "@/components/arc/button/button";
export function Stepper({
  days,
  change,
}: {
  days: number;
  change: (n: number) => void;
}) {
  const field = useRef<HTMLInputElement>(null);
  function step(delta: number) {
    change(days + delta);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      field.current
        ?.getAnimations()
        .filter((a) => a.id === "cc-step")
        .forEach((a) => a.cancel());
      field.current?.animate?.(
        [
          {
            filter: "blur(3px)",
            opacity: 0.3,
            transform: "translateY(" + delta * 4 + "px)",
          },
          { filter: "blur(0px)", opacity: 1, transform: "translateY(0)" },
        ],
        { id: "cc-step", duration: 260, easing: "cubic-bezier(.16,1,.3,1)" },
      );
    }
  }
  return (
    <span className="cc-step">
      <button
        type="button"
        className="hw-icbtn hw-action-circle cc-circle"
        aria-label="One fewer working day"
        disabled={days <= 1}
        onClick={() => step(-1)}
      >
        <Minus />
      </button>
      <input
        ref={field}
        aria-label="Working days between updates"
        inputMode="numeric"
        required
        value={days || ""}
        onChange={(e) => {
          if (/^\d{0,2}$/.test(e.target.value)) change(Number(e.target.value));
        }}
      />
      <button
        type="button"
        className="hw-icbtn hw-action-circle cc-circle"
        aria-label="One more working day"
        disabled={days >= 90}
        onClick={() => step(1)}
      >
        <Plus />
      </button>
    </span>
  );
}
export function Schedule({
  presets = true,
  day,
  days,
  change,
}: {
  presets?: boolean;
  day: string;
  days: number;
  change: (days: number) => void;
}) {
  const valid = Number.isInteger(days) && days >= 1 && days <= 90;
  const position = Math.max(1, Math.min(90, Math.round(days)));
  return (
    <div className="cc-schedule">
      <div className="cc-days">
        Every <Stepper days={days} change={change} />
        {days === 1 ? "working day" : "working days"}
      </div>
      <DayRange
        label="Contact interval"
        position={position}
        max={90}
        change={change}
      />
      <div className="cc-scale">
        <span>1 day</span>
        <span>90 days</span>
      </div>
      {presets && (
        <GlassTabs
          futureGlass
          size="sm"
          aria-label="Quick intervals"
          className="cc-quick"
          options={[3, 5, 7, 10, 15].map((n) => ({
            value: String(n),
            label: n + " days",
          }))}
          value={[3, 5, 7, 10, 15].includes(days) ? String(days) : null}
          onValueChange={(v) => change(Number(v))}
        />
      )}
      <div className="cc-example">
        <strong>
          {valid
            ? "Contact today, next update due " + formatDay(add(days, day), day)
            : "Choose between 1 and 90 working days"}
        </strong>
        <small>
          Personal contact restarts the clock. Weekends, bank holidays and
          office closures are skipped.
        </small>
      </div>
    </div>
  );
}
export function InitialSchedule({
  day,
  interval,
  busy,
  save,
}: {
  day: string;
  interval: number;
  busy: boolean;
  save: (n: number) => void;
}) {
  const [days, change] = useState(interval);
  return (
    <section className="est-inline cc-edit" aria-label="Contact frequency">
      <h2>Contact frequency</h2>
      <fieldset
        disabled={busy}
        style={{ border: 0, padding: 0, minWidth: 0, margin: 0 }}
      >
        <Schedule presets={false} day={day} days={days} change={change} />
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: 8,
            marginTop: 16,
          }}
        >
          {days !== interval && (
            <ScheduleButton variant="ghost" onClick={() => change(interval)}>
              Reset
            </ScheduleButton>
          )}
          <ScheduleButton
            variant="primary"
            disabled={
              !Number.isInteger(days) ||
              days < 1 ||
              days > 90 ||
              days === interval
            }
            onClick={() => save(days)}
          >
            {busy ? "Saving..." : "Save schedule"}
          </ScheduleButton>
        </div>
      </fieldset>
    </section>
  );
}
