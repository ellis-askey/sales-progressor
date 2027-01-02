"use client";
import { useState } from "react";
import { AppointmentCalendar, AppointmentDiary, AppointmentReminders } from "./Diary";
import { useDirectBooking } from "./DirectBooking";
import type { work } from "@/lib/services/appointments/work";

type Entries = Awaited<ReturnType<typeof work>>;
export function AppointmentWork({ entries, today }: { entries: Entries; today?: string }) {
  const direct = useDirectBooking(true);
  const [selected, select] = useState(today ?? "");
  if (!entries.length) return null;
  const counts = new Map<string, number>();
  for (const e of entries) counts.set(e.day, 1 + (counts.get(e.day) ?? 0));
  const lookup = new Map(entries.map((e) => [e.id, e]));
  const open = (id: string, panel: Parameters<typeof direct.open>[2]) => {
    const e = lookup.get(id);
    if (e) void direct.open(e.target, e.address, panel, e.minutes);
  };
  const day = entries.filter((e) => e.day === selected);
  if (today)
    return (
      <>
        {direct.drawer}
        <AppointmentCalendar today={today} selected={selected} counts={counts} onSelect={select} />
        {day.length > 0 && selected !== today && (
          <AppointmentDiary title={day[0].call.scheduled?.day} entries={day} onOpen={open} />
        )}
      </>
    );
  return (
    <>
      {direct.drawer}
      {(["attention", "upcoming", "snoozed", "autopilot"] as const).map((group) => {
        const files = entries.flatMap((e) => {
          const items = e.reminders.filter((r) => r.group === group);
          for (const r of items) lookup.set(r.id, e);
          return items.length ? [{ id: e.id, property: { address: e.address, photoUrl: null }, items }] : [];
        });
        return files.length ? (
          <AppointmentReminders key={group} variant={group} files={files} onOpen={open} empty="" />
        ) : null;
      })}
    </>
  );
}
