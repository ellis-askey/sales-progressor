"use client";

// CalendarDateTile — a reusable, canonical calendar date tile. A premium tear-off
// calendar leaf: porcelain in light, charcoal in dark, lifted from its surface with
// a hairline, a top-edge highlight, a restrained shadow and a folded bottom-right
// corner that is part of the material (CSS, not an icon on top). Month in small
// coral, the day prominent in the agreed numeral, weekday beneath in secondary.
// A restrained paper-turn plays ONLY when the displayed date genuinely changes
// (e.g. midnight rollover) — never on every render — and respects reduced motion.
// The date is derived in the application timezone (Europe/London). Suitable for any
// date-led interface across TSP.

import { useEffect, useRef, useState } from "react";

export type CalendarDateTileProps = { date?: Date; dateISO?: string; size?: "sm" | "md" | "lg"; showWeekday?: boolean; className?: string };

const TZ = "Europe/London";
function parts(d: Date) {
  const month = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: TZ }).format(d);
  const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", timeZone: TZ }).format(d);
  const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: TZ }).format(d);
  const key = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d); // YYYY-MM-DD, stable
  return { month, day, weekday, key };
}

export function CalendarDateTile({ date, dateISO, size = "md", showWeekday = true, className }: CalendarDateTileProps) {
  const d = date ?? (dateISO ? new Date(dateISO) : new Date());
  const { month, day, weekday, key } = parts(d);
  const [turning, setTurning] = useState(false);
  const prev = useRef<string | null>(null);

  useEffect(() => {
    if (prev.current !== null && prev.current !== key) {
      setTurning(true);
      const t = setTimeout(() => setTurning(false), 640);
      prev.current = key;
      return () => clearTimeout(t);
    }
    prev.current = key;
  }, [key]);

  return (
    <div className={`hw-cal${className ? " " + className : ""}`} data-size={size} data-turning={turning || undefined} role="img" aria-label={`${weekday} ${day} ${month}`}>
      <div className="hw-cal-face" key={key} suppressHydrationWarning>
        <span className="hw-cal-month">{month}</span>
        <span className="hw-cal-day">{day}</span>
        {showWeekday && <span className="hw-cal-wd">{weekday}</span>}
      </div>
    </div>
  );
}
