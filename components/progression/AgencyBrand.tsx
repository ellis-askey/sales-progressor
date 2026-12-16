"use client";
import { useState,type ComponentProps,type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { EmailBrandingStudio } from "@/components/account/v2/EmailBrandingStudio";
import { EmailStudio } from "@/components/account/v2/EmailStudio";
import { EmailSignatureCard } from "@/components/account/v2/EmailSignatureCard";
import type { AgencyWorkspace } from "./AgencyWorkspace";
import { BrandSkeleton,Choices,Resize,Unavailable } from "./BrandStudio";
import { SenderStudio,RepliesStudio } from "./BrandConnections";
import "./brand-studio.css";

type Props=ComponentProps<typeof AgencyWorkspace>;
const destinations=["Identity","Sender","Replies","Sign-off"] as const;
export type BrandTab=typeof destinations[number];
export function AgencyBrand({d,signature,emailStudio,demo,initial,logo}:{d:Props["detail"];signature:Props["signature"];emailStudio?:boolean;demo?:string;initial?:BrandTab;logo:ReactNode}){
 const params=useSearchParams();
 const returned=params.get("inbound")??params.get("outlook");
 const [view,set]=useState<BrandTab>(initial??(returned?"Replies":"Identity"));
 const [visited,track]=useState<BrandTab[]>([view]);
 const [retry,reset]=useState(false);
 const base="/api/agent/clients/"+encodeURIComponent(d.agencyId);
 const studio={initial:d.branding,endpoint:base+"/logo",future:true,request:brandingRequest(demo)};
 return <section className="fa-brand fa-panel fg-surface">
   <div className="fa-line bs-head">
    <h2>Email branding</h2>
    <Choices label="Brand settings" value={view} options={destinations} change={next=>{set(next);track(v=>v.includes(next)?v:[...v,next])}}/>
   </div>
   <Resize>{destinations.map(dest=>visited.includes(dest)&&<div key={dest} hidden={dest!==view} className="bs-destination">
    {demo==="Loading"?<BrandSkeleton view={dest}/>:demo==="Unavailable"&&!retry?<Unavailable retry={()=>reset(true)}/>:
     dest==="Identity"?(d.independent?<div className="fa-actions">{logo}<div><strong>{d.name}</strong><p>This agency manages its own logo and colours. You can still edit your sign-off.</p></div></div>:
       emailStudio?<EmailStudio {...studio} identityName={d.name}/>:<EmailBrandingStudio {...studio}/>):
     dest==="Sender"?<SenderStudio base={base} demo={demo} name={d.name} logo={logo}/>:
     dest==="Replies"?<RepliesStudio base={base} demo={demo} name={d.name} returned={returned}/>:
     <EmailSignatureCard initial={signature} future demo={demo} target={{kind:"client",agencyId:d.agencyId}} title={"Your sign-off for "+d.name}
       subtitle="Used for solicitor and enquiry chases and emails sent from a file. Buyer and seller emails use the agency’s branding."/>}
   </div>)}</Resize>
 </section>
}

export function brandingRequest(demo?:string){return demo?async(_url:string,opts:RequestInit)=>{
    await new Promise(r=>setTimeout(r,450));
    if(demo==="Action fails"||demo==="Save fails")return Response.json({error:"Couldn’t save branding. Try again."},{status:400});
    if(opts.method==="POST" && _url.endsWith("/logo")){
      const body=JSON.parse(String(opts.body));
      return Response.json({url:"data:"+body.mimetype+";base64,"+body.dataBase64+"#",tileColor:"#ffffff",align:"left",scale:"md"});
    }
    return Response.json({});
  }:fetch}
