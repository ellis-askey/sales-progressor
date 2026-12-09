'use client';

import { useState, type ReactNode } from "react";
import { CalendarBlank } from "@phosphor-icons/react";
import { Button } from "@/components/arc/button/button";
import { DateField } from "@/components/ui/DateField";
import { Popover } from "@/components/ui/Popover";

function offsetDate(today: string, days: number) {
  const date = new Date(today + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function TaskScheduleMenu({ today, value, label, children, disabled, onSave }: {
  today: string;
  value: string;
  label: string;
  children: ReactNode;
  disabled: boolean;
  onSave: (date: string | null) => void;
}) {
  const [date, setDate] = useState("");
  const nextMonday = ((8 - new Date(today + "T12:00:00Z").getUTCDay()) % 7) || 7;
  const quick = [
    { label: "Today", value: today }, { label: "Tomorrow", value: offsetDate(today, 1) },
    { label: "Next week", value: offsetDate(today, nextMonday) }, { label: "No date", value: null },
  ];
  return <Popover preset="popover" width={248} focusFirstOnKeyboardOpen trigger={open => (
    <button type="button" className="hw-quiet fgtd-date" data-overdue={!!value && value < today}
      disabled={disabled} aria-label={label} aria-expanded={open}
      onClick={() => setDate(value)}><CalendarBlank size={15} aria-hidden />{children}</button>
  )}>
    {close => <div className="fgtd-schedule" aria-label="Schedule task">
      <div className="fgtd-quick-dates" role="group" aria-label="Quick dates">
        {quick.map(option => <Button key={option.label} type="button" size="sm" variant="secondary"
          aria-pressed={(option.value ?? "") === date} onClick={() => {
            setDate(option.value ?? "");
            close();
            onSave(option.value);
          }}>{option.label}</Button>)}
      </div>
      <form onSubmit={event => { event.preventDefault(); if (!date || date < today) return; close(); onSave(date); }}>
        <DateField aria-label="Choose a date" min={today} value={date} onChange={event => setDate(event.target.value)} className="agent-input" />
        <Button size="sm" type="submit" variant="secondary" disabled={!date || date < today} aria-label="Apply due date"><CalendarBlank size={15} /> Apply</Button>
      </form>
    </div>}
  </Popover>;
}
