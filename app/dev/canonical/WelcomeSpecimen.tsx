"use client";

import { useEffect, useState } from "react";
import { usePortalTheme } from "@/lib/agent/use-portal-theme";
import { WelcomeAutomations } from "@/components/agent/WelcomeAutomations";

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
    <div style={{maxWidth:mobile?360:1120,margin:"auto"}}>
      <WelcomeAutomations dark={isNight} key={state+business} fixture={state} business={business} prefs={prefs} change={change}
        back={()=>setNotice("Back to welcome")} next={()=>setNotice("Preferences confirmed in preview only")}
        save={async()=>({ok:true})}/>
    </div>
  </div>;
}
