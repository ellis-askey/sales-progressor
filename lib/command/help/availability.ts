import {forReader} from "@/lib/help/filter";
import {roles,type Guide,type Person} from "./registry";
export { appointmentDrafts } from "./appointment-drafts";

// Maximum eligible audience only. Real readers must still pass the session and file checks.
export function canPreviewReader(g:Guide,person:Person){
  const copy=Object.fromEntries(g.parts.map(p=>[p.key,p.key]));
  return forReader([{guide:g.id,version:1,copy,fingerprint:"sample"}],{[g.id]:"sample"},{
    person,queue:true,migration:true,messages:true,news:true,mailbox:true,first:false,appointmentSettings:true,directBooking:true,
    appointmentConnections:true,invitations:true,
    hasClients:true,mcp:true,file:"sample",path:"/agent/hub"
  }).length>0;
}
export function hasReader(g:Guide){
  return roles.some(person=>canPreviewReader(g,person));
}
