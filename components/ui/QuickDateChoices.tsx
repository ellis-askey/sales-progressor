import "@/components/reminders/snooze-quick-choices.css";

export function QuickDateChoices<T extends string|number>({label,options,selected,onSelect,disabled}:{
  label:string; options:{label:string;value:T}[]; selected:T|null; onSelect:(value:T)=>void; disabled?:boolean;
}){
  return <div className="snooze-quick-choices" role="group" aria-label={label}
    style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:6}}>
    {options.map(option=><button key={option.label} type="button" aria-pressed={selected===option.value} disabled={disabled}
      onClick={()=>onSelect(option.value)} className={"agent-segment-pill agent-segment-pill-sm"+(selected===option.value?" on":"")}
      style={{width:"100%",justifyContent:"center",textAlign:"center"}}>{option.label}</button>)}
  </div>;
}
