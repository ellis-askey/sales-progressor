"use client";

import {useEffect,useState} from "react";
import {Clock,WarningCircle,CheckCircle} from "@phosphor-icons/react";
import {CopyButton} from "@/components/arc/copy-button/copy-button";
import {Disclosure,Recovery} from "./SenderPanels";
import {Button} from "@/components/arc/button/button";
import {LabelInput} from "@/components/ui/LabelInput";
import {Select} from "@/components/ui/Select";

import {relativeHost} from "@/lib/verified-emails/dns-host";
import {isValidEmail} from "@/lib/utils";
import {Choices,Reveal} from "./BrandStudio";
import type {SenderStatus} from "./SenderDomainSection";

export type Domain=NonNullable<SenderStatus["domain"]>;
type RecordData=Domain["cnameRecords"][number];

const guides=[
 ["Cloudflare","Choose your domain, then DNS → Records → Add record.","Name","Target","For verification CNAMEs, set Proxy status to DNS only.","https://developers.cloudflare.com/dns/manage-dns-records/how-to/create-dns-records/"],
 ["GoDaddy","In Domain Portfolio, select the domain, then DNS → Add New Record.","Name","Value","Enter the short name without the domain.","https://www.godaddy.com/en-uk/help/add-a-cname-record-19236"],
 ["Namecheap","In Domain List, choose Manage → Advanced DNS → Host Records → Add New Record.","Host","Value","If Host Records is unavailable, another service may manage your DNS.","https://www.namecheap.com/support/knowledgebase/article.aspx/434/2237/how-do-i-set-up-host-records-for-a-domain/"],
 ["123-reg","Open the domain overview, then DNS → Add New Record.","Name","Value","Use the short name. For CNAME values, 123-reg asks for a final full stop.","https://www.123-reg.co.uk/support/domains/how-do-i-set-up-a-cname-record-on-my-domain-name/"],
 ["IONOS","Open your domain’s DNS settings, then Add record.","Hostname","Points to","","https://www.ionos.co.uk/help/domains/general-information-about-dns-settings/managing-dns-settings-in-control-center/"],
 ["Squarespace","Open the domain’s DNS settings, then Custom Records → Add record.","Name","Data","If you used Google Domains, check where your domain is managed now.","https://support.squarespace.com/hc/en-us/articles/31119879125645-DNS-records-for-web-hosting"],
 ["Other / not sure","Look for DNS settings or Manage records in your domain account.","Host / Name","Value / Points to","Your email provider or original registrar may not manage DNS. Ask your website developer or IT team if you’re unsure.",""]
];


export function TechnicalValue({label,value,record}:{label:string;value:string;record:string}){
 return <div className="sd-field"><small>{label}</small><div className="sd-value fg-surface-inset">
   <code dir="ltr">{value}</code><CopyButton variant="plain" iconOnly label={"Copy "+label+" for "+record} value={value}/>
 </div></div>;
}
export function DnsRecord({record:r,zone,index,provider=""}:{record:RecordData;zone:string;index:number;provider?:string}){
 const short=relativeHost(r.host,zone);
 const id="record "+index;
 const mx=r.type.toLowerCase()==="mx";
 const guide=!mx&&guides.find(g=>g[0]===provider);
 return <section className="sd-record">
   <div className="sd-kind"><strong>{r.type.toUpperCase()}</strong><small>{mx?"Reply routing":"Sending authentication"}</small></div>
   <div className="sd-fields">
    <TechnicalValue label={short===r.host?"Full name":(guide?guide[2]:"Host / Name")+" · short host"} value={short} record={id}/>
    <TechnicalValue label={mx?"Mail server":guide?guide[3]:"Value / Points to"} value={r.data} record={id}/>
   </div>
   {short!==r.host&&<div><p>{!mx&&["GoDaddy","123-reg"].includes(provider)?"Use the short name here.":"Use the short host if the form adds ."+zone+" for you."}</p>
    <Disclosure label="Need the full name?"><p>Use this only if the provider needs the entire host, including the domain.</p><TechnicalValue label="Full name" value={r.host} record={id}/></Disclosure></div>}
 </section>
}

export function instructionText(domain:Domain){
 return ["Keep existing website and mail records. For each entry, use the short host if the form adds the domain automatically, otherwise use the full name.",
   ...domain.cnameRecords.map((r,i)=>["Record "+(i+1)+" — "+r.type.toUpperCase(),
     ...(r.type.toLowerCase()==="mx"?["Separate reply routing for this subdomain only. Confirm priority with the DNS administrator. This record is not part of the sender check."]:[]),
     "Short host: "+relativeHost(r.host,domain.domain),"Full name: "+r.host,"Value: "+r.data].join("\n"))
 ].join("\n\n");
}

export function ProviderGuide({provider,choose,zone,disabled}:{provider:string;choose:(s:string)=>void;zone:string;disabled:boolean}){
 const guide=guides.find(g=>g[0]===provider);
 return <div className="sd-guide">
   <p>Who manages DNS for <strong>{zone}</strong>? This may be different from your email provider.</p>
   <Select label="DNS provider" value={provider} onChange={choose} disabled={disabled} height={42} radius={10}
     placeholder="Choose a provider" options={guides.map(([name])=>({value:name,label:name==="Squarespace"?"Squarespace / former Google Domains":name}))}/>
   {guide&&<Reveal key={provider}><div className="sd-guide-text">
     <strong>{guide[1]}</strong>
     {guide[5]?<><p>For each CNAME, put the host in <b>{guide[2]}</b> and the target in <b>{guide[3]}</b>. {guide[4]}</p>
       <a href={guide[5]} target="_blank" rel="noopener noreferrer">Open {provider}’s DNS guide ↗</a></>:<>
       <p>{guide[4]}</p><Disclosure label="Who should I ask?"><p>Your registrar sold you the domain. The DNS manager controls its records. The companies hosting your website and email may be separate. Ask whoever maintains the domain to check.</p></Disclosure></>}
   </div></Reveal>}
 </div>;
}

type RecordsProps={domain:Domain;provider?:string};
export function RecordCollection({domain,provider}:RecordsProps){
 return <div className="sd-records">{domain.cnameRecords.map((r,i)=><div key={i}><small>Record {i+1}</small><DnsRecord record={r} zone={domain.domain} index={i+1} provider={provider}/></div>)}</div>;
}
export function RecordNavigator({domain,provider,all=false}:{all?:boolean}&RecordsProps){
 const [index,go]=useState(0);
 const [list,show]=useState(all);
 const rows=domain.cnameRecords;
 const pos=Math.min(index,rows.length-1);
 if(!rows.length)return null;
 return <div className="sd-group">
  <div className="fa-line"><strong aria-live="polite">{list?"All sending records":"Record "+(pos+1)+" of "+rows.length}</strong>
   {rows.length>1&&<button className="hw-quiet fa-link" onClick={()=>show(!list)}>{list?"One at a time":"View all records"}</button>}
  </div>
  <Reveal key={list?"all":pos}>{list?<RecordCollection domain={domain} provider={provider}/>:<DnsRecord record={rows[pos]} zone={domain.domain} index={pos+1} provider={provider}/>}</Reveal>
  {!list&&rows.length>1&&<div className="fa-actions"><Button variant="secondary" disabled={!pos} onClick={()=>go(pos-1)}>Previous</Button><Button variant="secondary" disabled={pos===rows.length-1} onClick={()=>go(pos+1)}>Next record</Button></div>}
 </div>
}

export function VerificationResult({domain,result="",error="",checking=false}: {domain:Domain;result?:string;error?:string;checking?:boolean}){
 const valid=domain.status==="verified";
 const Icon=error?WarningCircle:valid?CheckCircle:Clock;
 return <div role="status"><Reveal key={checking?"checking":error||result||domain.status}>
  <div className="sd-group">
   <strong className={"sd-inline "+(error?"sd-error":valid?"fa-ok":"fa-warn")}><Icon size={18}/>{checking?"Checking sending records…":error?"Check unsuccessful":valid?"Domain authenticated":result?"Not yet confirmed":"Awaiting verification"}</strong>
   <p>{checking?"Looking for the changes to your domain.":error|| (valid?"Check the current sender to see which address is in use.":result?"Compare the saved records or allow more time for DNS to update.":"Save the sending records with your DNS provider first. A successful check can activate this sending address.")}</p>
   {!checking&&!valid&&(domain.dkimValid||domain.spfValid)&&<p>Last result · DKIM signing {domain.dkimValid?"recognised":"not confirmed"} · Sending host {domain.spfValid?"recognised":"not confirmed"}</p>}
   {!valid&&<Disclosure label="Troubleshoot DNS"><p>Compare each type, host and exact target. Check for a repeated domain ending and follow your provider’s instructions. Changes can take time. If a name is already in use, ask IT before changing anything.</p></Disclosure>}
  </div>
 </Reveal></div>
}

type Props={handoffError:string;domain:Domain;demo?:string;busy:string;result:string;error?:string;disabled?:boolean;check:()=>void;send:(to:string)=>Promise<boolean>};
export function ITInstructions({domain,busy,send,handoffError,demo,disabled}:Omit<Props,"check"|"result">){
 const [recipient,edit]=useState(demo==="IT failure"?"it@example.test":"");
 const [sent,confirm]=useState("");
 const [touched,touch]=useState(false);
 const valid=isValidEmail(recipient.trim());
 return <form className="sd-handoff" noValidate onSubmit={async e=>{
   e.preventDefault();touch(true);if(valid&&!busy&&!disabled&&sent!==recipient&&await send(recipient.trim()))confirm(recipient);
 }}>
   <div><h3>Ask IT to set up {domain.domain}</h3><p>Send the full record set to the person managing DNS. Once they’ve saved the changes, return here to check the sending domain.</p></div>
   <LabelInput type="email" label="IT contact email" fullWidth size="app" locked={!!disabled||!!busy} value={recipient} invalid={touched&&!valid} onBlur={()=>touch(true)} onChange={e=>edit(e.target.value.toLowerCase().trim())}/>
   {touched&&!valid&&<p role="alert">Enter a valid email address.</p>}
   <Disclosure label="Preview DNS instructions"><pre>{instructionText(domain)}</pre></Disclosure>
   {handoffError&&<Recovery title="Instructions not confirmed">{handoffError}</Recovery>}
   <div><Button type="submit" variant="accountPrimary" loading={busy==="it"} disabled={disabled||!!busy||!valid||sent===recipient}>{sent&&sent===recipient?"Instructions submitted":"Send instructions"}</Button></div>
 </form>
}

const tasks=["Find DNS","Add records","Verify"] as const;
export function DomainGuide({domain,check,send,demo,busy,result,error,disabled,handoffError}:Props){
 const [provider,choose]=useState(demo==="Provider selected"?"Cloudflare":demo==="Provider unknown"?"Other / not sure":"");
 const [hand,open]=useState(!!demo?.startsWith("IT "));
 const [task,change]=useState<typeof tasks[number]>(result||error?"Verify":demo==="Long DNS values"||demo==="Resumed domain"||demo==="DNS generated"?"Add records":"Find DNS");
 const records=domain.cnameRecords;
 const usable=Array.isArray(records)&&records.length>0&&records.every(r=>r&&[r.host,r.type,r.data].every(v=>typeof v==="string"&&v.trim()));
 useEffect(()=>{
   if(demo)return;
   const controller=new AbortController();
   fetch("/api/agent/verified-emails/detect-registrar",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({domain:domain.domain}),signal:controller.signal})
     .then(r=>r.ok?r.json():null).then(data=>{if(guides.some(g=>g[0]===data?.registrar))choose(old=>old||data.registrar)}).catch(()=>{});
   return ()=>controller.abort();
 },[demo,domain.domain]);

 const routing=usable?records.filter(r=>r.type.toLowerCase()==="mx"):[];
 const sending=usable?records.filter(r=>r.type.toLowerCase()!=="mx"):[];
 const guidance=<ProviderGuide provider={provider} choose={choose} zone={domain.domain} disabled={!!disabled}/>;
 return <div className="bs-stack">
  <div className="fa-line">
   {!hand&&<Choices label="Domain setup" options={tasks} value={task} change={change}/>}
   {usable&&<Button variant="secondary" disabled={disabled} onClick={()=>open(!hand)}>{hand?"Back to DNS":"Ask IT for help"}</Button>}
  </div>
  {!usable&&<Recovery title="Incomplete DNS records">Reload the configuration before sharing it.</Recovery>}
  <div className="sd-hand-wrap" hidden={!hand}>{usable&&<ITInstructions {...{domain,busy,send,handoffError,demo,disabled}}/>}</div>
  <div hidden={hand}>
   <div className="sd-domain" data-records={task==="Add records"}>
    <aside className="sd-group">{task==="Find DNS"?<><h3>Find the domain settings</h3>{guidance}</>:<Disclosure label={provider||"Provider guidance"} initial={!!provider}>{guidance}</Disclosure>}
     <p>Keep existing mail and website records in place.</p>
    </aside>
    <Reveal key={task}>
     {task==="Find DNS"?<div className="sd-group sd-note fg-surface-inset">
      <strong>In the DNS manager</strong><p>Look for the option to add a record. You’ll enter the type, one host and its target for each entry, then save.</p>
      <div><Button variant="secondary" onClick={()=>change("Add records")}>Show records</Button></div>
     </div>:task==="Add records"?<>
       <RecordNavigator domain={{...domain,cnameRecords:sending}} provider={provider}/>
       {routing.length>0&&<div className="sd-routing">
        <strong>Separate reply routing · MX</strong>
        <p>Only needed to route replies through the listed subdomain. Sending authentication is checked separately. Confirm priority with your DNS administrator.</p>
        <Disclosure label="Show mail routing"><RecordCollection domain={{...domain,cnameRecords:routing}}/></Disclosure>
       </div>}
       <div><Button variant="secondary" onClick={()=>change("Verify")}>Review verification</Button></div>
      </>:<>
       <VerificationResult domain={domain} result={result} error={error} checking={busy==="dns"}/>
       <div className="fa-actions"><Button variant="accountPrimary" onClick={check} loading={busy==="dns"} disabled={disabled}>Check DNS records</Button><Button variant="secondary" onClick={()=>change("Add records")}>Review records</Button></div>
      </>}
    </Reveal>
   </div>
  </div>
 </div>
}
