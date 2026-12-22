"use client";
import "./client-settings.css";

import {useState, type ReactNode} from "react";
import {Switch} from "@/components/futureglass/liquid-glass/controls/Switch";
import {usePortalTheme} from "@/lib/agent/use-portal-theme";
import {Button} from "@/components/arc/button/button";
import {useShellFeedback} from "@/components/layout/futureglass/shell-feedback";
import {beginClientAction} from "./ClientFeedback";

export function SettingSwitch({label,detail,checked,disabled,onChange}:{
  label:string;detail:string;checked:boolean;disabled:boolean;onChange:(next:boolean)=>void
}){
  const {isNight}=usePortalTheme();
  return <div className="client-setting-row">
    <div><strong>{label}</strong><p>{detail}</p></div>
    <Switch label="" size="sm" theme={isNight?"dark":"light"} ariaLabel={label}
      checked={checked} disabled={disabled} onChange={()=>onChange(!checked)}/>
  </div>
}

export function ClientSetting({title,children,busy,disabled,submit}:{
  title:string;children:ReactNode;busy:boolean;disabled?:boolean;submit?:()=>void
}){
  return <div className="client-team" data-appearance="futureglass"><section className="fg-surface" aria-busy={busy}>
    <h2>{title}</h2>{children}
    {submit&&<div><Button variant="accountPrimary" loading={busy} disabled={disabled||busy} onClick={submit}>Save changes</Button></div>}
  </section></div>
}

export function useSettingSave(demo:boolean){
  const feedback=useShellFeedback();
  const [message,set]=useState("");
  async function save(action:()=>Promise<{ok:true}|{ok:false;error:string}>,title:string){
    set("");
    const pending=beginClientAction(feedback,"Saving settings…",!demo);
    try{
      if(demo){
        await new Promise(resolve=>setTimeout(resolve,400));
        set("Example only. No changes have been applied.");
        return true;
      }
      const result=await action();
      if(!result.ok){set(result.error);return false}
      pending.success(title);
      return true;
    } catch {
      set("Couldn’t confirm this change. Check the settings before retrying.");
      return false;
    } finally {pending.clear()}
  }
  return {save,notice:message?<p role={demo?"status":"alert"}>{message}</p>:null};
}
