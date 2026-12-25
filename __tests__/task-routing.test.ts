import {agendaDestination,agendaGroups} from "../lib/hub-agenda";
import {fileRecipient,resolveTaskRoutes} from "../lib/services/task-routing";
import {prisma} from "../lib/prisma";
import type {ManualTaskWithRelations as Task} from "../lib/services/manual-tasks";

jest.mock("@/lib/prisma",()=>({prisma:{propertyTransaction:{findMany:jest.fn()},user:{findMany:jest.fn()}}}));
jest.mock("@/lib/supabase-storage",()=>({getAvatarPublicUrl:(path:string)=>path}));
jest.mock("@/lib/security/access-scope",()=>({scopeTransactionWhere:()=>({})}));
const person={id:"jo",name:"Jo",role:"sales_progressor",progressionBusinessId:"book"};
const file={id:"file",agencyId:"a",serviceType:"outsourced",assignedUser:person,progressionBusinessId:"book"};
const recipient=(f:unknown)=>fileRecipient(f as Parameters<typeof fileRecipient>[0]);
const task={id:"one",createdBy:{id:"alex",name:"Alex"},assignedTo:person,transactionId:"file",agencyId:"a",dueDate:new Date("2026-12-24T12:00:00Z"),status:"open"} as unknown as Task;
const group=(id:string,t:Task=task)=>agendaGroups([t],id,"2026-12-24");
test("one named assignee owns the day, only the sender waits",()=>{
  expect(group("jo").remaining).toBe(1);
  expect(group("alex")).toMatchObject({remaining:0,delegated:[task]});
  expect(group("sam")).toMatchObject({remaining:0,delegated:[],team:[task]});
  expect(group("alex",{...task,assignedTo:null}).remaining).toBe(1);
  expect(group("alex",{...task,status:"done"}).delegated).toHaveLength(0);
});
test("undated incoming tasks and requests have distinct homes",()=>{
  const undated={...task,dueDate:null};
  expect(group("jo",undated).inbox).toHaveLength(1);
  expect(group("jo",{...undated,isAgentRequest:true})).toMatchObject({inbox:[],requests:[expect.anything()]});
  expect(group("jo",{...task,isAgentRequest:true})).toMatchObject({remaining:1,requests:[]});
});
test("file recipients require current business or agency membership",()=>{
  expect(recipient(file)).toBe(person);
  expect(recipient({...file,progressionBusinessId:"elsewhere"})).toBeNull();
  expect(recipient({...file,assignedUser:{...person,deactivatedAt:new Date()}})).toBeNull();
  const staff={agencyId:"a",role:"director",isInHouseProgressor:true};
  expect(recipient({...file,serviceType:"self",assignedUser:staff})).toBe(staff);
  expect(recipient({...file,serviceType:"self",agencyId:"b",assignedUser:staff})).toBeNull();
});
test("linked requests move to the new progressor and disappear from the previous inbox",async()=>{
  (prisma.propertyTransaction.findMany as jest.Mock).mockResolvedValue([file]);
  const request={...task,isAgentRequest:true,assignedTo:null};
  const read=(id:string)=>resolveTaskRoutes([request],{} as never,id);
  expect(await read("old")).toEqual([]);
  expect((await read("jo"))[0].assignedTo?.id).toBe("jo");
  (prisma.propertyTransaction.findMany as jest.Mock).mockResolvedValue([{...file,assignedUser:null}]);
  expect(group("alex",(await read("alex"))[0]).unrouted).toHaveLength(1);
  expect(await read("jo")).toEqual([]);
});
test("a general request loses its destination if the progressor no longer covers that agency",async()=>{
  (prisma.user.findMany as jest.Mock).mockResolvedValue([person]);
  (prisma.propertyTransaction.findMany as jest.Mock).mockResolvedValue([]);
  const general={...task,isAgentRequest:true,transactionId:null};
  expect(await resolveTaskRoutes([general],{} as never,"jo")).toEqual([]);
  expect((await resolveTaskRoutes([general],{} as never,"alex"))[0].routingIssue).toBe(true);
});


test("the editor forecasts where a recipient will find each assignment",()=>{
  const today="2026-12-24";
  expect(agendaDestination("",today,false)).toBe("Inbox");
  expect(agendaDestination("",today,true)).toBe("Requests");
  expect(agendaDestination(today,today,true)).toBe("Today");
  expect(agendaDestination("2026-12-25",today,false)).toBe("Upcoming");
  expect(agendaDestination("2026-12-23",today,false)).toBe("Overdue");
});

import {assignmentDate, nudgeInterval, nudgeWindow, taskHistory} from "../lib/task-handover";

const now=Date.parse("2026-12-24T11:00:00Z");
const delegated:Task={...task,createdAt:new Date(now-3*nudgeInterval),handovers:[
  {kind:"nudge",at:new Date(now-5000),actor:task.createdBy,to:person},
  {kind:"assigned",at:new Date(now-2*nudgeInterval),actor:task.createdBy,to:person}
]};
test("nudge is reserved for an open delegation by the sender",()=>{
  expect(nudgeWindow(task,"alex",now)?.ready).toBe(true);
  expect(nudgeWindow(task,"jo",now)).toBeNull();
  expect(nudgeWindow(task,"other",now)).toBeNull();
  for(const update of [{assignedTo:null},{assignedTo:task.createdBy},{routingIssue:true},{status:"done" as const},{isReview:true},{isPossible:true}]){
    expect(nudgeWindow({...task,...update},"alex",now)).toBeNull();
  }
});
test("nudge cooldown follows the task and recipient and expires at 24 hours",()=>{
  expect(nudgeWindow(delegated,"alex",now+nudgeInterval-5001)?.ready).toBe(false);
  expect(nudgeWindow(delegated,"alex",now+nudgeInterval-5000)?.ready).toBe(true);
  expect(nudgeWindow({...delegated,assignedTo:{...person,id:"sam"}},"alex",now)?.ready).toBe(true);
});
test("history keeps previous assignments and does not invent an assignment date",()=>{
  expect(assignmentDate(task)).toBeUndefined();
  const changed:Task={...delegated,assignedTo:{id:"sam",name:"Sam"},handovers:[
    {kind:"assigned",at:new Date(now),actor:task.createdBy,to:{id:"sam",name:"Sam"}},...delegated.handovers!
  ]};
  expect(assignmentDate(changed)).toEqual(new Date(now));
  expect(taskHistory(changed).map(e=>e.text)).toEqual(["Alex assigned the task to Sam","Alex nudged Jo","Alex assigned the task to Jo","Alex created the task"]);
});
test("completed handovers leave waiting and never inflate the sender's daily total",()=>{
  const at=new Date(now);
  const finished:Task={...delegated,status:"done",completedAt:at,handovers:[
    {kind:"completed",at,actor:person},...delegated.handovers!
  ]};
  expect(group("alex",finished)).toMatchObject({handedBack:[finished],delegated:[],remaining:0,completed:0});
  expect(group("jo",finished).completed).toBe(1);
  expect(taskHistory(finished).filter(row=>row.text.includes("completed"))).toHaveLength(1);
  expect(agendaGroups([finished],"alex","2026-12-25").handedBack).toHaveLength(0);
});

test("completed linked requests never give today's credit to a replacement progressor",async()=>{
  (prisma.propertyTransaction.findMany as jest.Mock).mockResolvedValue([{...file,assignedUser:{...person,id:"next"}}]);
  const finished={...task,status:"done" as const,isAgentRequest:true,completedAt:task.dueDate};
  const read=(id:string,t:Task=finished)=>resolveTaskRoutes([t],{} as never,id);
  expect(await read("next")).toEqual([]);
  expect(group("jo",(await read("jo"))[0]).completed).toBe(1);
  expect((await read("alex"))[0].assignedTo?.id).toBe("jo");
  expect(await read("next",{...finished,assignedTo:null})).toEqual([]);
  expect((await read("alex",{...finished,assignedTo:null}))[0].assignedTo).toBeNull();
  (prisma.propertyTransaction.findMany as jest.Mock).mockResolvedValue([]);
  expect(await read("jo")).toEqual([]);
});
