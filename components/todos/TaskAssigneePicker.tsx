'use client';

import { useEffect, useState, useRef } from "react";
import type { listFutureGlassTaskAssignees } from "@/app/actions/manual-tasks";
import { ContactAvatar } from "@/components/ui/Avatar";
import { ErrorState, RowSkeleton } from "@/app/dev/components/align/hub/states";

import { TaskResultSearch } from "./TaskPropertyPicker";

export type TaskAssignee = Awaited<ReturnType<typeof listFutureGlassTaskAssignees>>[number];
export const taskIdentityRole = (role: string) => role === "sales_progressor" || role === "admin" || role === "superadmin"
  ? "progressor" as const : role === "director" || role === "negotiator" ? "agent" as const : "other" as const;

export function TaskAssigneePicker({ transactionId, value, onChange, preview, request=false }: {
  request?:boolean; transactionId: string; value: string; onChange: (person: TaskAssignee) => void; preview?: TaskAssignee[];
}) {
  const select=useRef(onChange);
  select.current=onChange;
  const [attempt, setAttempt] = useState(0);
  const [people, setPeople] = useState<TaskAssignee[]>([]);

  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  useEffect(() => {
    if (preview) return;
    const controller = new AbortController();
    const query = new URLSearchParams();
    if(request)query.set("request","1");
    if (transactionId) query.set("transactionId", transactionId);
    setState("loading");
    fetch("/api/agent/to-do/assignees?" + query, {
      cache: "no-store",
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]),
    }).then(async response => {
      if (!response.ok) throw new Error("Could not load team members");
      const result: TaskAssignee[] = await response.json();
      if (!controller.signal.aborted) {
        setPeople(result);
        setState("ready");
      }
    }).catch(() => {
      if (!controller.signal.aborted) setState("error");
    });
    return () => controller.abort();
  }, [transactionId, preview, attempt, request]);
  const eligiblePeople = preview ?? people;
  const only=request && (preview || state==="ready") && eligiblePeople.length===1?eligiblePeople[0]:null;
  useEffect(()=>{if(only && !value)select.current(only)},[only?.id,value]);
  if(!preview && state==="loading")return <div aria-busy="true" aria-label="Loading team members"><RowSkeleton rows={2}/></div>;
  if(!preview && state==="error")return <ErrorState onRetry={()=>setAttempt(value=>value+1)}/>;
  if(request && !eligiblePeople.length)return <p className="task-routing-hint" role="status">{transactionId
    ?"No other progressor is assigned to this property. Check the file assignment or keep this task for yourself."
    :"No eligible progressor is available. Link a property or keep this task for yourself."}</p>;
  if(only)return <div className="fgtd-assignment-selection"><ContactAvatar shimmer contact={only} image={only.image} identityRole={taskIdentityRole(only.role)} size={28}/>{only.name}</div>;
  return <TaskResultSearch label={request?"Choose a progressor":"Search team members"} resultsLabel="Eligible team members" value={value}
    empty={eligiblePeople.length?"No matching team members":"No eligible team members"} showAll
    items={eligiblePeople} name={person=>person.name} onSelect={onChange}
    icon={person=><ContactAvatar shimmer contact={{name:person.name}} image={person.image} identityRole={taskIdentityRole(person.role)} size={24}/>}/>;
}
