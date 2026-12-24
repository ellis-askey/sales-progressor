"use client";
import {useState} from "react";
import {StatePicker} from "./HubCardSpecimens";
import {Workspace} from "@/components/focus/client-care/ClientCare";
import {sample,scenarios} from "../client-care/sample";
import "@/components/focus/client-care/care.css";
export function ClientCareSpecimen(){
  const [scenario,set]=useState("Populated");
  return <div className="cc-page cc-live fgsh-root" data-fg-neutral="" data-appearance="futureglass">
    <StatePicker label="Client care" options={scenarios} value={scenario} onChange={set}/>
    <div className="cc-stage"><Workspace key={scenario} scenario={scenario} initialRows={sample(scenario)} recover={()=>set("Populated")}/></div>
  </div>
}
