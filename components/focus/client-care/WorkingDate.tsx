import {useState} from "react";
import {CalendarBlank,CaretLeft,CaretRight} from "@phosphor-icons/react";
import {Popover} from "@/components/ui/Popover";
import {date,iso} from "./care";
import {isWorkingDay} from "@/lib/emails/working-hours";

// Native date fields cannot disable individual UK holidays.
export function WorkingDate({label,value,min,change}:{label:string;value:string;min:string;change:(v:string)=>void}){
  const [page,set]=useState(value<min?min:value);
  const first=date(page.slice(0,7)+"-01");
  const move=(n:number)=>{const d=new Date(first);d.setUTCMonth(d.getUTCMonth()+n);set(iso(d))};
  const days=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
  return <div className="cc-picker"><span>{label}</span>
    <Popover preset="popover" placement="bottom-start" width={272} focusFirstOnKeyboardOpen trigger={open=>
      <button type="button" aria-expanded={open} aria-label={label+" "+value} className="cc-date-trigger">{date(value).toLocaleDateString("en-GB")}<CalendarBlank size={16}/></button>}>
      {close=><div className="cc-month">
        <button type="button" aria-label="Previous month" disabled={page.slice(0,7)<=min.slice(0,7)} onClick={()=>move(-1)}><CaretLeft/></button>
        <strong aria-live="polite">{first.toLocaleDateString("en-GB",{month:"long",year:"numeric"})}</strong>
        <button type="button" aria-label="Next month" onClick={()=>move(1)}><CaretRight/></button>
        {["Mo","Tu","We","Th","Fr","Sa","Su"].map(x=><small key={x}>{x}</small>)}
        {Array.from({length:days},(_,i)=>{
          const d=new Date(first);d.setUTCDate(i+1);const key=iso(d);
          return <button type="button" key={key} style={i?undefined:{gridColumn:(first.getUTCDay()+6)%7+1}}
            aria-label={d.toLocaleDateString("en-GB",{dateStyle:"full"})} aria-pressed={key===value}
            disabled={key<min||!isWorkingDay(d)} onClick={()=>{change(key);close()}}>{i+1}</button>
        })}
      </div>}
    </Popover>
  </div>
}
