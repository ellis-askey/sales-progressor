import type {Session} from "next-auth";
import type {AgentVisibility} from "@/lib/services/agent";
import {readChainActions} from "@/lib/services/hub-chain-actions";
import {readTodoTasks} from "@/lib/services/todo-workspace";
import {listTaskProperties} from "@/lib/services/work-queue";
import {taskViewer} from "@/lib/services/task-routing";
import {FutureGlassTodo} from "@/components/todos/FutureGlassTodo";
import {HubChainActions} from "@/components/hub/HubChainActions";
import {HubWorkState} from "@/components/hub/HubWorkState";

type Context={session:Session;vis:AgentVisibility};
export async function HubChainSlot({session,vis}:Context){
  const result=await readChainActions(session,vis).catch(()=>undefined);
  if(result===undefined)return <HubWorkState chain error/>;
  if(result===null)return null;
  return <HubChainActions viewerImage={result.viewerImage} rows={result.rows} first={result.first} viewerId={session.user.id} role={session.user.role}/>;
}

export async function HubAgendaSlot({session,vis,firstRun=false}:Context & {firstRun?:boolean}){
  const internal=!!vis.internalMode;
  const result=await Promise.all([
    readTodoTasks(session,true),listTaskProperties(vis),taskViewer(session),
  ]).catch(()=>null);
  if(!result)return <HubWorkState error/>;
  const [tasks,files,viewer]=result;
  const canRequest=!firstRun && !internal && ["director","negotiator"].includes(session.user.role);
  return <FutureGlassTodo hub viewer={viewer} tasks={tasks} files={files} internal={internal} viewerId={session.user.id} canRequest={canRequest}/>;
}
