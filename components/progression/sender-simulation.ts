import type {SenderStatus} from "./SenderDomainSection";
export type Identity=SenderStatus&{example?:{name:string;from:string;replyTo:string;tier:number}};
export type Task="single"|"domain"|"confirm-link"|"resend"|"dns"|"it"|"check";
export const responses=["Success","Not recognised","Partial DNS","Provider unavailable","Link rejected","Resend failure","IT failure","Rate limited"];

export function sampleDomain(zone="example.test",verified=false){
 return {domain:zone,id:"example-domain",status:verified?"verified":"pending",spfValid:verified,dkimValid:verified,
  cnameRecords:["em4512","s1._domainkey","s2._domainkey","progression"].map((host,i)=>({
    type:i===3?"mx":"cname",host:host+"."+zone,data:["u4512.delivery.example.test","s1.domainkey.u4512.example.test","s2.domainkey.u4512.example.test","mx.example.test"][i]
  }))};
}

export function senderFixture(state:string,name:string):Identity{
 const zone=state==="Long DNS values"?"residential-property-management.north-west.example.test":"example.test";
 const domain=state.startsWith("DNS ")||state.startsWith("IT ")||state.startsWith("Provider ")||["Long DNS values","Partial DNS","Resumed domain","Domain active","Activation required"].includes(state)?
   sampleDomain(zone,["Activation required","Domain active"].includes(state)):null;
 if(domain&&state==="Partial DNS")domain.dkimValid=true;
 const verified=["Verified","Replacing sender","Domain active","Read only"].includes(state);
 const custom=domain||verified||["Pending verification","Verification failed","Invalid link","Resend failure","Verification processing"].includes(state);
 const senderEmail=custom?"sales@"+zone:null;
 const from=verified?senderEmail!:state==="Agency default"?"agency@example.test":state==="Long address"?"international.residential.sales.progression@riverside-residential-property.example.test":state==="Activation required"?"alex.updates@example.test":"updates@thesalesprogressor.co.uk";
 const tier=verified?1:state==="Agency default"?2:state==="Activation required"?3:4;
 return {senderEmail,senderVerified:verified,domain,method:domain?.status==="verified"?"domain":custom?"single":null,
  example:state==="Partial information"?undefined:{name:"Alex at "+name,from,replyTo:tier<3?from:"Sale-specific reply address",tier}};
}

// Local examples only. Never pass a link, recipient, session or request into this adapter.
export function simulateSender(current:Identity,task:Task,address:string,outcome:string):Identity{
 const active=(from:string):Identity=>({...current,senderEmail:from,senderVerified:true,example:{name:current.example?.name??"Alex",tier:1,from,replyTo:from}});
 if(task==="confirm-link")return active(current.senderEmail!);
 if(task==="dns"&&current.domain){
   const valid=outcome==="Success";
   const domain={...current.domain,dkimValid:valid||outcome==="Partial DNS",spfValid:valid,status:valid?"verified":"pending"};
   return valid?{...active(current.senderEmail!),method:"domain",domain}:{...current,domain};
 }
 if(task==="domain"||task==="single"){
   const zone=address.split("@")[1];
   const existing=current.domain?.domain===zone?current.domain:null;
   if(task==="domain"&&existing?.status==="verified")return {...active(address),method:"domain"};
   return {...current,senderEmail:address,senderVerified:false,method:"single",
    domain:task==="domain"?existing??sampleDomain(zone):current.domain,
    example:current.example?.tier===1?{name:current.example.name,from:"updates@thesalesprogressor.co.uk",replyTo:"Sale-specific reply address",tier:4}:current.example};
 }
 return current;
}
