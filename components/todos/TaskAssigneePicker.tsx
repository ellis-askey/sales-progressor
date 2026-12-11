'use client';

import { useEffect, useState } from "react";
import type { listFutureGlassTaskAssignees } from "@/app/actions/manual-tasks";
import { ContactAvatar } from "@/components/ui/Avatar";
import { ErrorState, NeutralEmpty, RowSkeleton } from "@/app/dev/components/align/hub/states";
import { Users } from "@phosphor-icons/react";
import { SearchField } from "@/components/ui/SearchField";

export type TaskAssignee = Awaited<ReturnType<typeof listFutureGlassTaskAssignees>>[number];
export const taskIdentityRole = (role: string) => role === "sales_progressor" || role === "admin" || role === "superadmin"
  ? "progressor" as const : role === "director" || role === "negotiator" ? "agent" as const : "other" as const;

export function TaskAssigneePicker({ transactionId, value, onChange, preview }: {
  transactionId: string; value: string; onChange: (person: TaskAssignee) => void; preview?: TaskAssignee[];
}) {
  const [attempt, setAttempt] = useState(0);
  const [people, setPeople] = useState<TaskAssignee[]>([]);
  const [query, setQuery] = useState("");
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  useEffect(() => {
    if (preview) return;
    const request = new AbortController();
    const query = new URLSearchParams();
    if (transactionId) query.set("transactionId", transactionId);
    setState("loading");
    fetch("/api/agent/to-do/assignees?" + query, {
      cache: "no-store",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(30_000)]),
    }).then(async response => {
      if (!response.ok) throw new Error("Could not load team members");
      const result: TaskAssignee[] = await response.json();
      if (!request.signal.aborted) {
        setPeople(result);
        setState("ready");
      }
    }).catch(() => {
      if (!request.signal.aborted) setState("error");
    });
    return () => request.abort();
  }, [transactionId, preview, attempt]);
  const eligiblePeople = preview ?? people;
  const matches = eligiblePeople.filter(person => person.name.toLowerCase().includes(query.trim().toLowerCase()));
  return <div className="fgtd-assignee">
    <SearchField futureGlass ariaLabel="Search team members" placeholder="Search team members" value={query} onChange={setQuery} />
    {!preview && state === "loading" ? <div aria-busy="true" aria-label="Loading team members"><RowSkeleton rows={2} /></div> :
      !preview && state === "error" ? <ErrorState onRetry={() => setAttempt(value => value + 1)} /> :
      matches.length ? <ul className="fgtd-picker" aria-label="Eligible team members">{matches.map(person =>
        <li key={person.id}><button type="button" className="hw-quiet" aria-pressed={value === person.id} onClick={() => onChange(person)}>
          <ContactAvatar contact={{ name: person.name }} image={person.image} identityRole={taskIdentityRole(person.role)} size={24} />
          {person.name}
        </button></li>)}</ul> : <NeutralEmpty icon={<Users size={20} />}
        heading={eligiblePeople.length ? "No matching team members" : "No eligible team members"}
        text={eligiblePeople.length ? "Try a different name." : "There are no team members available for this task."} />}
  </div>;
}
