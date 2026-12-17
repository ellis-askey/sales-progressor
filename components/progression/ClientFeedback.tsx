"use client";

import { useClientReducedMotion } from "./useClientMotion";
import { createContext, useContext, type ReactNode } from "react";
import { useAgentToast } from "@/components/agent/AgentToaster";
import { ShellFeedbackIsland, ShellFeedbackProvider, useShellFeedback, type FeedbackHandle } from "@/components/layout/futureglass/shell-feedback";


const BusinessGlass = createContext(false);
export const useBusinessGlass=()=>useContext(BusinessGlass);
export function BusinessFeedback({children,owner}:{children:ReactNode;owner:boolean}){
  const reduced=useClientReducedMotion();
  return <BusinessGlass.Provider value><ShellFeedbackProvider>
    <div className="client-settings" data-appearance="futureglass">
      <div className="client-feedback"><ShellFeedbackIsland reduced={!!reduced}/></div>
      {owner&&<a className="hw-quiet" href="/agent/clients">Back to Clients</a>}
      {children}
    </div>
  </ShellFeedbackProvider></BusinessGlass.Provider>;
}

export function useClientToast(glass=false){
  const fallback=useAgentToast();
  const feedback=useShellFeedback();
  const settings=useContext(BusinessGlass);
  if(!settings&&!glass)return fallback;
  const toast:typeof fallback.toast={
    success:(title,opts)=>feedback.notify(title,opts?.description),
    error:(title,opts)=>feedback.error(title,opts?.description),
    warning:(title,opts)=>feedback.error(title,opts?.description),
    info:(title,opts)=>feedback.publish({kind:"info",title,detail:opts?.description}),
  };
  return {toast};
}

// A pending pill is only necessary when the operation outlasts the control feedback.
// A recovery message in an open dialog owns its announcement.
export function beginClientAction(shell:ReturnType<typeof useShellFeedback>,title:string,enabled=true){
  let handle:FeedbackHandle|undefined;
  const timer=enabled?setTimeout(()=>{handle=shell.publish({kind:"pending",title})},450):undefined;
  return {
    success(message:string,detail?:string){
      clearTimeout(timer);
      if(enabled){if(handle)handle.succeed(message,detail);else shell.notify(message,detail)}
      handle=undefined;
    },
    clear(){clearTimeout(timer);handle?.remove()}
  };
}
