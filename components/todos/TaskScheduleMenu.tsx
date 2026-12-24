'use client';

import { useState, type ReactNode } from "react";
import { CalendarBlank } from "@phosphor-icons/react";
import { AccountPrimaryButton } from "@/components/ui/AccountPrimaryButton";
import { QuickDateChoices } from "@/components/ui/QuickDateChoices";
import { DateField } from "@/components/ui/DateField";
import { Popover } from "@/components/ui/Popover";

function offsetDate(today: string, days: number) {
  const date = new Date(today + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function TaskScheduleMenu({ circle=false, today, value, label, children, disabled, onSave }: {
  circle?: boolean;
  today: string;
  value: string;
  label: string;
  children?: ReactNode;
  disabled: boolean;
  onSave: (date: string | null) => void;
}) {
  const [date, setDate] = useState("");
  const nextMonday = ((8 - new Date(today + "T12:00:00Z").getUTCDay()) % 7) || 7;
  const quick = [
    { label: "Today", value: today }, { label: "Tomorrow", value: offsetDate(today, 1) },
    { label: "Next week", value: offsetDate(today, nextMonday) }, { label: "No date", value: "" },
  ];
  const [choice,setChoice]=useState<string|null>(null);
  const selected=quick.find(option=>option.label===choice);
  const next=selected?.value??date;
  const valid=next!==value && (next>=today || choice==="No date");
  return <Popover preset="popover" width={232} placement="bottom-end" restoreTriggerFocus focusFirstOnKeyboardOpen trigger={open => (
    <button type="button" className={circle?"hw-icbtn hw-action-circle agenda-calendar":"hw-quiet fgtd-date"} data-overdue={!!value && value < today}
      disabled={disabled} aria-label={label} aria-expanded={open}
      onClick={() => {setDate(value);setChoice(quick.find(option=>option.value===value)?.label??null)}}>{circle?<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="3.5" y="5" width="17" height="16" rx="2.5"/><path d="M8 3v4m8-4v4M4 10h16"/>
        <path className="agenda-calendar-tick" d="m9 15 2 2 4-4"/>
      </svg>:<CalendarBlank size={15} aria-hidden />}{children}</button>
  )}>
    {close => <div className="fgtd-schedule" aria-label="Schedule task">
      <strong>Due date</strong>
      <QuickDateChoices label="Quick dates" options={quick.map(({label})=>({label,value:label}))}
        selected={choice} onSelect={label=>{setChoice(label);setDate("")}}/>
      <DateField aria-label="Choose a date" wrapperClassName="snooze-date" min={today} value={selected?"":date}
        onChange={event=>{setChoice(null);setDate(event.target.value)}} className="agent-input agent-input-sm"/>
      <AccountPrimaryButton type="button" size="sm" disabled={!valid}
        onClick={()=>{if(valid){close();onSave(next||null)}}}>
        {choice==="No date"?"Remove due date":"Apply due date"}
      </AccountPrimaryButton>
    </div>}
  </Popover>;
}
