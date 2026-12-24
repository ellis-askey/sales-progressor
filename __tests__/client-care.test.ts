import {assess,after,elapsed,classifyContact,matches,searchSide,type Side} from "@/components/focus/client-care/care";
import {addWorkingDays} from "@/lib/emails/working-hours";
const row:Side={id:1,started:"2026-12-10",side:"Buyer",people:[{name:"Alex",email:"alex@example.com",phone:"+44 7700 900123"}],address:"The View",town:"Bath",photo:null,events:[]};
const sent={type:"outbound",method:"email",isAutomated:false,status:"sent",failedAt:null,externalHandoff:false};
test("First contact has a fixed deadline, then becomes overdue",()=>{
  expect(assess(row,5,"2026-12-11").state).toBe("Due today");
  expect(assess(row,5,"2026-12-14").late).toBe(1);
});
test("Incoming, automated and sale updates leave personal timing intact",()=>{
  const a=assess({...row,events:[{kind:"incoming",at:"2026-12-15",title:"Question"},{kind:"progress",at:"2026-12-15",title:"Searches"},{kind:"auto",at:"2026-12-15",title:"Progress"},{kind:"personal",at:"2026-12-14",title:"Intro call"}]},5,"2026-12-15");
  expect(a.due).toBe("2026-12-21");
  expect(matches(a,"Incoming contact")).toBe(true);
});
test("Voicemail left counts, an unanswered phone call does not",()=>{
  expect(classifyContact({...sent,method:"voicemail"})).toBe("personal");
  expect(classifyContact({...sent,type:"internal_note",method:"voicemail"})).toBe("attempt");
  expect(classifyContact({...sent,externalHandoff:true})).toBeNull();
});
test.each(["queued","scheduled","failed","bounced","cancelled","draft"])("%s does not count",status=>{
  expect(classifyContact({...sent,status})).not.toBe("personal");
});
test("Working day schedule matches the office calendar through closures, DST and holidays",()=>{
  for(const d of ["2026-12-22","2026-03-27","2026-05-01","2026-10-23"]){
    expect(after(5,d)).toBe(addWorkingDays(new Date(d+"T12:00:00Z"),5).toISOString().slice(0,10));
  }
});
test("Missing sides can be postponed or paused and partial details are discoverable",()=>{
  expect(assess({...row,people:[],paused:true},5).state).toBe("Paused");
  expect(assess({...row,people:[],until:"2026-12-16"},5).state).toBe("Up to date");
  const a=assess({...row,people:[...row.people,{name:"Jo",phone:"",email:""}]},5);
  expect(a.missing).toBe(false);expect(matches(a,"Missing details")).toBe(true);
});
test("An email failure can be found even after a phone conversation",()=>{
  expect(matches(assess({...row,events:[{kind:"personal",at:"2026-12-14",title:"Phone"},{kind:"failed",at:"2026-12-13",title:"Email failed"}]},5),"Failed email")).toBe(true);
});
test.each(["07700 900123","0044 7700 900123","ALEX@EXAMPLE","the view"])("Find client by %s",q=>expect(searchSide(row,q)).toBe(true));

test("Contact later slider and picker agree across closures and longer custom dates",()=>{
  for(const start of ["2026-12-14","2026-12-19","2026-12-25","2027-03-26"]){
    for(const days of [1,2,3,5,10,15,20,90,365]){
      expect(elapsed(start,after(days,start))).toBe(days);
    }
  }
});
