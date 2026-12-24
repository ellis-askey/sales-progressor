import { agendaGroups } from "../lib/hub-agenda";
import { setupDecision, checkAge } from "../lib/hub-chain-actions";
import type { ManualTaskWithRelations as Task } from "../lib/services/manual-tasks";

const base = {first:null, purchase:null, selling:null, saleFunds:false, onward:null, linked:false, pending:false, confirmed:false};
test("unknown and cash buyers are never labelled first-time buyers",()=>{
  expect(setupDecision({...base,purchase:"cash_buyer",onward:false}).buyer.state).toBe("unknown");
  expect(setupDecision({...base,first:true}).buyer.name).toBe("First-time buyer");
  expect(setupDecision({...base,first:true,saleFunds:true}).directions).toEqual(["below"]);
});
test("each side can be resolved independently, and linked files cannot be marked no chain",()=>{
  const both={...base,selling:true,onward:true};
  expect(setupDecision(both).directions).toEqual(["above","below"]);
  const above={state:"linked" as const,name:"Onward"};
  expect(setupDecision({...both,linked:true,above})).toMatchObject({directions:["below"],canConfirm:false});
  expect(setupDecision({...both,linked:true,above,below:above}).needed).toBe(false);
  expect(setupDecision({...base,linked:true,pending:true})).toMatchObject({needed:true,canConfirm:false});
});
test("confirmed files return when new information creates a dependency",()=>{
  const confirmed={...base,confirmed:true};
  expect(setupDecision(confirmed).needed).toBe(false);
  for(const change of [{onward:true},{selling:true},{saleFunds:true},{purchase:"cash_from_proceeds"}]){
    expect(setupDecision({...confirmed,...change})).toMatchObject({changed:true,needed:true,canConfirm:false});
  }
});
test("check-ins respect recent contact and the last progress update",()=>{
  const now=Date.now(), ago=(days:number)=>new Date(now-days*86400000);
  expect(checkAge(ago(10),null,ago(2),now)).toBeNull();
  expect(checkAge(ago(10),ago(6).toISOString(),null,now)).toBeNull();
  expect(checkAge(ago(10),ago(7).toISOString(),ago(3),now)).toBe(7);
});
test("UK day, requests, delegation and progress use distinct populations",()=>{
  const task=(id:string,fields:object={})=>({id,status:"open",createdBy:{id:"me"},...fields} as Task);
  const today=new Date("2026-06-01T23:30Z"), earlier=new Date("2026-06-01T06:00Z");
  const groups=agendaGroups([
    task("now",{dueDate:today}),task("late",{dueDate:earlier}),task("review",{dueDate:today,isReview:true}),
    task("possible",{dueDate:today,isPossible:true}),task("mine",{createdBy:{id:"other"},assignedTo:{id:"me"},dueDate:today}),
    task("incoming",{createdBy:{id:"other"},isAgentRequest:true}),task("outgoing",{isAgentRequest:true,dueDate:today}),
    task("later",{dueDate:new Date("2026-06-04")}),task("unscheduled"),
    task("finished",{status:"done",dueDate:earlier,completedAt:today}),
    task("delegated",{status:"done",dueDate:earlier,completedAt:today,assignedTo:{id:"other"}}),
  ],"me","2026-06-02");
  expect(groups.remaining).toBe(3);
  expect(groups.completed).toBe(1);
  expect(groups.current.map(t=>t.id)).toEqual(["now","mine"]);
  expect(groups.overdue.map(t=>t.id)).toEqual(["late"]);
  expect(groups.requests.map(t=>t.id)).toEqual(["incoming"]);
  expect(groups.delegated.map(t=>t.id)).toEqual(["outgoing"]);
  expect(groups.upcoming.map(t=>t.id)).toEqual(["later"]);
  expect(groups.inbox.map(t=>t.id)).toEqual(["unscheduled"]);
});
