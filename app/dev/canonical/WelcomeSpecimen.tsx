"use client";

import { useEffect, useState } from "react";
import { WELCOME_PRIMARY_CSS } from "@/components/agent/welcome-steps-styles";
import { usePortalTheme } from "@/lib/agent/use-portal-theme";
import { AutomationInformation } from "@/components/agent/AutomationInformation";
import type { Example } from "@/lib/email/welcome-examples";
import { WelcomeAutomations, automationOptions, messages } from "@/components/agent/WelcomeAutomations";

const states = ["All","Partial","None","No branding","Sending","Success","Failure","Loading","Unavailable"];
export function WelcomeSpecimen() {
  const {isNight} = usePortalTheme();
  const [business,setBusiness] = useState(false);
  const [mobile,setMobile] = useState(false);
  const [state,setState] = useState("All");
  const [notice,setNotice] = useState("");
  const [prefs,change] = useState({client:true,solicitor:true,enquiries:true,weekly:true,chain:true});
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setBusiness(params.get("welcome") === "business");
    setMobile(params.get("size") === "mobile");
  }, []);
  return <div style={{scrollMarginTop:100}} id="welcome-review">
    <style>{WELCOME_PRIMARY_CSS}</style>
    <div className="flex flex-wrap items-center gap-2 mb-4 text-sm [&_select]:rounded-lg [&_select]:p-2 [&_select]:bg-[var(--agent-surface-elevated)] [&_button]:underline">
      <select aria-label="Account" value={business?"business":"agency"} onChange={e=>{setBusiness(e.target.value==="business");setNotice("")}}>
        <option value="agency">Estate agency</option><option value="business">Progression business</option>
      </select>
      <select aria-label="Welcome state" value={state} onChange={e=>{
        const s=e.target.value;
        setState(s); setNotice("");
        const on=s!=="None";
        change({client:on,solicitor:on,enquiries:on,weekly:on&&s!=="Partial",chain:on&&s!=="Partial"});
      }}>{states.map(s=><option key={s}>{s}</option>)}</select>
      <button type="button" aria-pressed={mobile} onClick={()=>setMobile(!mobile)}>{mobile?"Available width":"Mobile preview"}</button>
      <small role="status">{notice || "Simulated actions · No email will be sent"}</small>
    </div>
    <p className="mb-3 text-xs">Open the info buttons beside the timing summary and sender to review When this sends and Sender details.</p>
    <div style={{maxWidth:mobile?360:1120,margin:"auto"}}>
      <WelcomeAutomations dark={isNight} key={state+business} fixture={state} business={business} prefs={prefs} change={change}
        back={()=>setNotice("Back to welcome")} next={()=>setNotice("Preferences confirmed in preview only")}
        save={async()=>({ok:true})}/>
    </div>
  </div>;
}

export function AutomationInformationSpecimen() {
  const {isNight} = usePortalTheme();
  const [business, setBusiness] = useState(false);
  const [example, select] = useState<Example>("raiseBuyer");
  const [configured, configure] = useState(true);
  const options = automationOptions(business);
  const sender = {
    business,
    from: configured ? "Alex at Rose & Vale <alex@example.test>" : "Alex at Rose & Vale <updates@thesalesprogressor.co.uk>",
    clientSender: configured ? "configured" as const : "unconfigured" as const,
  };
  return <div className="space-y-4 text-sm">
    <div className="flex flex-wrap gap-3 [&_select]:max-w-full [&_select]:rounded-lg [&_select]:p-2 [&_select]:bg-[var(--agent-surface-elevated)]">
      <select aria-label="Business type" value={business ? "business" : "agency"} onChange={e=>setBusiness(e.target.value==="business")}>
        <option value="agency">Estate agency</option><option value="business">Progression business</option>
      </select>
      <select aria-label="Communication" value={example} onChange={e=>select(e.target.value as Example)}>
        {options.map(row=><optgroup key={row.key} label={row.title}>
          {row.choices.map(key=><option key={key} value={key}>{row.title} · {messages[key][0]}</option>)}
        </optgroup>)}
      </select>
      <select aria-label="Sender setup" value={configured ? "yes" : "no"} onChange={e=>configure(e.target.value==="yes")}>
        <option value="yes">Configured sender</option><option value="no">No configured sender</option>
      </select>
    </div>
    <div className="flex flex-wrap gap-4">
      <div className="flex items-center gap-2">When this sends <AutomationInformation dark={isNight} example={example}/></div>
      <div className="flex items-center gap-2">Sender details <AutomationInformation dark={isNight} sender={sender}/></div>
    </div>
  </div>;
}
