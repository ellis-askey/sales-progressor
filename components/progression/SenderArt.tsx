"use client";
import {motion} from "motion/react";
import {motionTokens} from "@/components/arc/lib/motion-tokens";
import {useClientReducedMotion} from "./useClientMotion";

type Illustration="inbox"|"domain"|"verify"|"handoff";

function DomainNode(){
 return <>
  <rect x="20" y="7" width="88" height="32" rx="8" fill="var(--agent-surface-elevated)"/>
  <circle cx="38" cy="23" r="10"/><ellipse cx="38" cy="23" rx="4" ry="10"/>
  <path d="M28 23H48M57 20H96M57 26H82"/>
  <path d="M64 39V51M18 64V51H110V64M64 51V64" stroke="var(--agent-text-secondary)"/>
  {[1,47,93].map(x=><g key={x} transform={"translate("+x+" 64)"}>
    <rect width="34" height="20" rx="5" fill="var(--agent-surface-elevated)"/>
    <circle cx="8" cy="10" r="2" className="sd-accent"/><path d="M15 10H26"/>
  </g>)}
 </>;
}
function Letter(){
 return <>
  <path d="M5 36L59 4Q64 1 69 4L123 36V75Q123 83 115 83H13Q5 83 5 75Z" fill="var(--agent-surface-nested)"/>
  <path d="M22 46V17Q22 12 27 12H101Q106 12 106 17V46L64 72Z" fill="var(--agent-surface-elevated)"/>
  <path d="M5 36L64 72L123 36M8 81L46 61M82 61L120 81M34 25H93M34 34H73"/>
  <circle cx="109" cy="64" r="19" fill="var(--agent-surface-elevated)"/>
  <path d="M100 64L107 71L119 57" className="sd-accent" strokeWidth="2.5"/>
 </>;
}
export function SenderArt({kind,checking=false,confirmed=false}:{kind:Illustration;checking?:boolean;confirmed?:boolean}){
 const reduced=useClientReducedMotion();
 const wide=kind==="verify"||kind==="handoff";
 const active=confirmed&&!checking;
 return <svg className="sd-art" viewBox={wide?"0 0 334 98":"0 0 134 98"} fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
  <g transform="translate(3 4)">{kind==="inbox"?<Letter/>:<DomainNode/>}</g>
  {wide&&<>
   <path d="M148 49H198" stroke="var(--agent-text-secondary)" strokeDasharray="3 6"/>
   {kind==="handoff"&&<path d="M193 44L199 49L193 54"/>}
   <motion.path d="M148 49H198" initial={false} animate={{pathLength:checking||active?1:0,opacity:checking||active?1:0}}
    transition={{duration:reduced?0:motionTokens.duration.considered,ease:motionTokens.ease.inOut}} stroke={active?"var(--agent-success)":"var(--agent-info)"}/>
   <g transform="translate(204 4)">
    {kind==="handoff"?<>
     <rect x="26" y="6" width="95" height="70" rx="9" fill="var(--agent-surface-elevated)"/>
     <circle cx="76" cy="30" r="10"/><path d="M56 57C57 38 95 38 96 57"/>
     <g transform="translate(1 44)"><rect width="62" height="41" rx="6" fill="var(--agent-surface-elevated)"/><path d="M3 4L31 25L59 4M4 38L21 19M41 19L58 38"/></g>
    </>:<>
     <rect x="11" y="14" width="105" height="64" rx="9" fill="var(--agent-surface-elevated)"/>
     <path d="M14 18L63 53L113 18M14 74L48 43M80 43L112 74"/>
     <g stroke={active?"var(--agent-success)":"currentColor"}>
      <circle cx="105" cy="66" r="20" fill="var(--agent-surface-elevated)"/>
      {active?<path d="M96 66L103 73L115 59" strokeWidth="2.5"/>:<><circle cx="103" cy="64" r="8"/><path d="M109 70L116 77"/></>}
     </g>
    </>}
   </g>
  </>}
 </svg>
}
