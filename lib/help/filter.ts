import { isEntry } from "./entry";
import { guides, validCopy, visibleParts, destination, type Person, type Copy } from "@/lib/command/help/registry";
import type { Article } from "./reader";

export type Access={
  appointmentSettings?:boolean;
  directBooking?:boolean;
  appointmentConnections?:boolean;
  invitations?:boolean;
  person:Person; queue:boolean; migration:boolean; messages:boolean; news:boolean; mailbox:boolean;
  first:boolean; hasClients:boolean; mcp?:boolean; file?:string; path:string;
};
export type Released={guide:string;version:number;copy:Copy;fingerprint:string};

export function forReader(rows:Released[],hashes:Record<string,string>,a:Access):Article[]{
  const agency=a.person==="director"||a.person==="negotiator";
  return rows.flatMap((r):Article[]=>{
    const g=guides.find(x=>x.id===r.guide);
    if(!g || !r.fingerprint || hashes[g.id]!==r.fingerprint || !validCopy(g,r.copy))return [];
    const parts=visibleParts(g,a.person,a.first?"first":"list");
    if(!parts.length)return [];
    if(g.id.startsWith("appointments.")&&!a.appointmentSettings)return [];
    if(g.id==="appointments.direct"&&!a.directBooking)return [];
    if(g.id==="appointments.connections"&&!a.appointmentConnections)return [];
    if(g.id==="appointments.invitations"&&(!a.invitations||!a.directBooking||!a.file))return [];
    const n=Number(g.id.slice(6));
    // Invitation and enrolment guidance needs the invitation context, never infer it from the URL.
    if(isEntry(g.id))return [];
    if(g.id==="help.w114" && !a.mcp)return [];
    if((n===15&&!a.news)||(n===20&&!a.migration)||(n===34&&!a.messages)||(n===72&&!a.mailbox))return [];
    if(!a.queue && ([50,51,68,70,113].includes(n)||g.id==="mail.pending.move"))return [];
    if(!agency && !a.hasClients && [17,18,19].includes(n))return [];
    if(!agency && n===84)return [];
    if([26,27].includes(n)&&!["director","owner"].includes(a.person))return [];
    const route=destination(g,a.person);
    const target=route.replace("[id]",a.file??"[id]").replace("/clients/[agencyId]","/clients");
    const href=target.startsWith("/agent/")&&!target.includes("[")&&target!==a.path&&![109,110,111].includes(n)&&!(n===49&&!a.queue)?target:undefined;
    const exact=target===a.path;
    const related=target!=="/agent/hub"&&a.path.startsWith(target+"/");
    const relevant=exact||related;
    const priority=exact?1000:related?target.length:0;
    const steps=parts.filter(p=>!["title","answer","retry"].includes(p.key)).map(p=>r.copy[p.key]);
    return [{id:g.id,version:r.version,title:r.copy.title,answer:r.copy.answer,area:g.area,
      priority,keywords:g.aliases,steps,retry:r.copy.retry,href,relevant}];
  });
}

