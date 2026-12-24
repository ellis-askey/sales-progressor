import test from "node:test";
import assert from "node:assert/strict";
import {assess,after,classifyContact,type Side} from "./care";

const side:Side={id:"file:vendor",side:"Seller",address:"Example",town:"Town",photo:null,
 people:[{name:"A",phone:"1",email:""},{name:"B",phone:"",email:"b@example.org"}],
 events:[{kind:"progress",title:"Searches back",at:"2026-12-14"},{kind:"auto",title:"Automatic email",at:"2026-12-12"},
 {kind:"incoming",title:"Reply",at:"2026-12-11"},{kind:"personal",title:"Spoke to A",at:"2026-12-07"}]};
const day="2026-12-14";
test("Joint sellers share a single personal contact date, separate from automation and progress",()=>{
 const a=assess(side,5,day);
 assert.equal(a.due,day);
 assert.equal(a.state,"Due today");
 assert.equal(a.automated?.at,"2026-12-12");
 assert.equal(a.recent.length,1);
 assert.equal(a.last?.at,"2026-12-07");
});
test("Personal overrides, pause and postponement take precedence over defaults",()=>{
 assert.equal(assess(side,3,day).state,"Overdue");
 assert.equal(assess({...side,interval:10},3,day).state,"Up to date");
 assert.equal(assess({...side,paused:true},3,day).state,"Paused");
 assert.equal(assess({...side,until:day},3,day).state,"Due today");
 assert.equal(assess({...side,started:day,events:[]},5,day).due,"2026-12-15");
 assert.equal(assess({...side,started:"2026-12-11",events:[]},5,day).label,"First contact");
 assert.equal(after(1,"2026-12-11"),day);
});
test("Live dates use the supplied day, including progress after a same-day call",()=>{
 const a=assess({...side,events:[{kind:"progress",title:"Change",at:"2027-02-01",timestamp:3},{kind:"personal",title:"Call",at:"2027-02-01",timestamp:2}]},1,"2027-02-02");
 assert.equal(a.state,"Due today");
 assert.equal(a.recent.length,1);
});
test("Only successful personal outreach restarts the clock",()=>{
 const sent={type:"outbound",method:"email",isAutomated:false,status:"sent",failedAt:null,externalHandoff:false};
 assert.equal(classifyContact(sent),"personal");
 for(const status of ["draft","scheduled","queued","cancelled"])assert.equal(classifyContact({...sent,status}),null);
 for(const status of ["bounced","failed"])assert.equal(classifyContact({...sent,status}),"failed");
 assert.equal(classifyContact({...sent,externalHandoff:true}),null);
 assert.equal(classifyContact({...sent,isAutomated:true}),"auto");
 assert.equal(classifyContact({...sent,method:"voicemail"}),"personal");
 assert.equal(classifyContact({...sent,type:"internal_note",method:"voicemail"}),"attempt");
 assert.equal(classifyContact({...sent,type:"internal_note"}),"note");
 assert.equal(classifyContact({...sent,type:"inbound"}),"incoming");
});
