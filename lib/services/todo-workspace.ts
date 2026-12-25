import "server-only";
import {withHandovers} from "./task-handover";
import type { Session } from "next-auth";
import {resolveTaskRoutes} from "./task-routing";
import { getAccessScope } from "@/lib/security/access-scope";
import { listAllTasksForAgent, listProgressorInboxTasks, listInHouseInboxTasks, listInternalSelfAssignedTasks } from "./manual-tasks";

export async function readTodoTasks(session: Session, futureGlass: boolean, history=true) {
  const {id, agencyId, role} = session.user;
  const internal = role === "sales_progressor" || role === "admin" || role === "superadmin";
  const scope = getAccessScope(session);
  const [own, inbox, team] = await Promise.all([
    agencyId ? listAllTasksForAgent(id,agencyId,true) : [],
    role === "sales_progressor" ? listProgressorInboxTasks(id,scope,futureGlass)
      : agencyId ? listInHouseInboxTasks(id,agencyId,futureGlass) : [],
    internal ? listInternalSelfAssignedTasks(scope,id) : [],
  ]);
  const all = [...own,...inbox,...team];
  // Current also needs resolved ownership for its completion controls.
  const unique = [...new Map(all.map(task=>[task.id,task])).values()];
  const rows=await resolveTaskRoutes(unique,scope,id);
  return history && futureGlass ? withHandovers(rows) : rows;
}
