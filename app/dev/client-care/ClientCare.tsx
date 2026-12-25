"use client";
import {useEffect,useState} from "react";
import {ArrowCounterClockwise,Sun,MoonStars,Target} from "@phosphor-icons/react";
import {sample,scenarios} from "./sample";
import {Workspace,Circle,Picker} from "@/components/focus/client-care/ClientCare";
const widths=["Desktop","Tablet","Mobile"];
export default function ClientCare(){
  const [dark,night]=useState(false),[width,resize]=useState(widths[0]),[scenario,choose]=useState(scenarios[0]),[revision,reset]=useState(0);
  useEffect(()=>{
    const root=document.documentElement, old=root.dataset.theme, oldNight=root.dataset.night;
    root.dataset.night=String(dark);
    root.dataset.theme=dark?"dark":"custom";
    return ()=>{if(oldNight===undefined)delete root.dataset.night;else root.dataset.night=oldNight;
      if(old===undefined)delete root.dataset.theme;else root.dataset.theme=old};
  },[dark]);
  return <main className="fgsh-root agent-shell-root oc-page cc-page" data-fg-neutral="" data-theme="custom" data-night={dark} data-appearance="futureglass">
    <div className="cc-stage" data-width={width}>
      <header className="cc-tools"><span><Target size={18}/> Client care preview</span>
        <Picker label="Preview width" items={widths} value={width} set={resize}/>
        <Picker label="Preview state" items={scenarios} value={scenario} set={choose}/>
        <Circle label="Reset preview" click={()=>reset(revision+1)}><ArrowCounterClockwise/></Circle>
        <Circle label={dark?"Light mode":"Dark mode"} click={()=>night(!dark)}>{dark?<Sun/>:<MoonStars/>}</Circle>
      </header>
      <Workspace start={scenario==="First look"?"sale":undefined} initialRows={sample(scenario)} key={scenario+revision} scenario={scenario} recover={()=>choose("Populated")}/>
      <footer>Sample files for 14 December 2026. Changes reset on reload. No messages are sent.</footer>
    </div>
  </main>
}
