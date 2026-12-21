"use client";

import {useEffect,useState,useRef,useId,type ReactNode} from "react";
import {Clock,WarningCircle,CheckCircle,ArrowRight,ArrowLeft,Info,ArrowBendUpLeft,EnvelopeSimple,Globe,SpinnerGap} from "@phosphor-icons/react";
import {CopyButton} from "@/components/arc/copy-button/copy-button";
import {Disclosure,Recovery} from "./SenderPanels";
import {Button} from "@/components/arc/button/button";
import {LabelInput} from "@/components/ui/LabelInput";
import {Select} from "@/components/ui/Select";

import {relativeHost} from "@/lib/verified-emails/dns-host";
import {isValidEmail} from "@/lib/utils";
import {SenderArt} from "./SenderArt";
import {Reveal} from "./BrandStudio";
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
 return <div className="sd-field"><small>{label}</small>
   <div className="sd-value"><code dir="ltr">{value}</code>
    <CopyButton variant="plain" iconOnly label={"Copy "+label+" for "+record} value={value}/>
   </div>
 </div>;
}

export function DnsRecord({record:r,zone,index,provider=""}:{record:RecordData;zone:string;index:number;provider?:string}){
 const short=relativeHost(r.host,zone),id="record "+index;
 const mx=r.type.toLowerCase()==="mx";
 const guide=!mx&&guides.find(g=>g[0]===provider);
 return <section className="sd-record fg-surface-inset" aria-label={id}>
   <div className="sd-record-head"><strong>{mx?"Mail routing record":"Add a DNS record"}</strong><small>Example layout for your DNS settings</small></div>
   <div className="sd-fields">
    <div className="sd-field"><small>Type</small><strong>{r.type.toUpperCase()}</strong></div>
    <div className="sd-host">
     <TechnicalValue label={short===r.host?"Full name":(guide?guide[2]:"Host / Name")+" (short)"} value={short} record={id}/>
     {short!==r.host&&<>
      <small>{!mx&&["GoDaddy","123-reg"].includes(provider)?"Enter the short name here.":"Use this if the form adds ."+zone+" automatically."}</small>
      <Disclosure label="Show full host"><p>Use this instead if the form needs the domain included.</p>
       <TechnicalValue label="Full name" value={r.host} record={id}/>
      </Disclosure>
     </>}
    </div>
    <TechnicalValue label={mx?"Mail server":guide?guide[3]:"Value / Points to"} value={r.data} record={id}/>
   </div>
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
 return <div className="sd-records">{domain.cnameRecords.map((r,i)=><div key={i}>
  {domain.cnameRecords.length>1&&<strong>Record {i+1}</strong>}
  <DnsRecord record={r} zone={domain.domain} index={i+1} provider={provider}/>
 </div>)}</div>;
}

export function RecordNavigator({domain,provider,all=false,onVerify}:{all?:boolean;onVerify?:()=>void}&RecordsProps){
 const [index,go]=useState(0);
 const [list,show]=useState(all);
 const rows=domain.cnameRecords;
 const pos=Math.min(index,rows.length-1);
 const anchor=useRef<HTMLDivElement>(null);
 function reveal(){
  requestAnimationFrame(()=>{
   const el=anchor.current;
   if(el&&el.getBoundingClientRect().top<70)el.scrollIntoView({block:"start",behavior:"instant"});
  });
 }
 if(!rows.length)return null;
 const last=pos===rows.length-1;
 return <div className="sd-group sd-navigator" ref={anchor}>
  <div className="fa-line"><strong aria-live="polite">{list?"All sending records":"Record "+(pos+1)+" of "+rows.length}</strong>
   {rows.length>1&&<Button variant="secondary" size="sm" onClick={()=>{show(!list);reveal()}}>{list?"Guided view":"View all records"}</Button>}
  </div>
  <Reveal key={list?"all":pos}>{list?<RecordCollection domain={domain} provider={provider}/>:<DnsRecord record={rows[pos]} zone={domain.domain} index={pos+1} provider={provider}/>}</Reveal>
  <div className="fa-actions">
   {!list&&rows.length>1&&<Button variant="secondary" disabled={!pos} onClick={()=>{go(pos-1);reveal()}}><ArrowLeft size={15}/>Previous</Button>}
   {!list&&!last?<Button variant="accountPrimary" onClick={()=>{go(pos+1);reveal()}}>Next record<ArrowRight size={15}/></Button>:
    onVerify&&<Button variant="accountPrimary" onClick={onVerify}>Go to verification<ArrowRight size={15}/></Button>}
  </div>
 </div>
}

export function VerificationResult({domain,result="",error="",checking=false,actions}: {domain:Domain;result?:string;error?:string;checking?:boolean;actions?:ReactNode}){
 const valid=domain.status==="verified";
 const signals=domain.dkimValid||domain.spfValid;
 const Icon=checking?SpinnerGap:error?WarningCircle:valid?CheckCircle:result||signals?Clock:Globe;
 const title=checking?"Checking DNS records":error?"Couldn’t complete the check":valid?"Domain authenticated":signals?"Some checks confirmed":result?"Not yet confirmed":"Ready to check";
 return <div className="sd-result fg-surface-inset">
   <div className="sd-diagram"><SenderArt kind="verify" checking={checking} confirmed={valid&&!error}/>
    <small>Domain records and email sending</small></div>
   <div className="sd-group">
    <div role="status"><Reveal key={title}>
     <div className="sd-group">
      <strong className={"sd-inline "+(checking?"":error?"sd-error":valid?"fa-ok":result||signals?"fa-warn":"")}><Icon size={18}/>{title}</strong>
      <h3>{domain.domain}</h3>
      <p>{checking?"Checking the sending records with the authentication service.":error||(valid?"The domain is verified for sending. Check the current sender to see which address is active.":result||signals?"Compare the saved entries with the supplied values. Recent changes may need more time to appear.":"Once you’ve saved the sending records, check them here. A successful check can activate this address.")}</p>
      {!checking&&!valid&&signals&&<div className="sd-signals"><small>Last available results</small>
       {([["DKIM signing",domain.dkimValid],["Sending host",domain.spfValid]] as const).map(([key,ok])=><div key={key}>{key}<strong className={ok?"fa-ok":"fa-warn"}>{ok?"Recognised":"Unconfirmed"}</strong></div>)}
      </div>}
     </div>
    </Reveal></div>
    {actions}
   </div>
 </div>
}

function Troubleshooting(){
 return <Disclosure label="Troubleshoot DNS">
  <dl className="sd-tips">
   <dt>Type and target</dt><dd>Match each type and copy the entire target. Follow any formatting instructions for your provider.</dd>
   <dt>Host name</dt><dd>Check whether the form adds your domain. A repeated ending can point to the wrong host.</dd>
   <dt>Existing record or no access</dt><dd>Leave existing records in place. Ask the domain administrator for help.</dd>
   <dt>Check failed or changes still missing</dt><dd>Try again later. A failed request doesn’t tell us whether your entries are correct.</dd>
  </dl>
 </Disclosure>
}
type Props={handoffError:string;domain:Domain;demo?:string;busy:string;result:string;error?:string;disabled?:boolean;check:()=>void;send:(to:string)=>Promise<boolean>};
export function ITInstructions({domain,busy,send,handoffError,demo,disabled,onVerify}:Omit<Props,"check"|"result">&{onVerify?:()=>void}){
 const submitted=demo==="IT submitted";
 const [recipient,edit]=useState(demo==="IT failure"||submitted?"it@example.test":"");
 const [sent,confirm]=useState(submitted?"it@example.test":"");
 const [touched,touch]=useState(false);
 const valid=isValidEmail(recipient.trim()),id=useId();
 const done=!!sent&&sent===recipient;
 const count=domain.cnameRecords.length;
 const mx=domain.cnameRecords.some(r=>r.type.toLowerCase()==="mx");
 return <form className="sd-handoff" noValidate onSubmit={async e=>{
   e.preventDefault();touch(true);if(valid&&!busy&&!disabled&&!done&&await send(recipient.trim()))confirm(recipient);
 }}>
  <div className="sd-parcel fg-surface-inset">
    <SenderArt kind="handoff"/>
    <div><small>DNS instructions for</small><strong>{domain.domain}</strong></div>
    <p>{count} {count===1?"record":"records"} with short and full hosts, targets and guidance on protecting existing records.{mx?" Includes separate MX reply routing.":""}</p>
    <Disclosure label="Preview instructions"><pre>{instructionText(domain)}</pre></Disclosure>
  </div>
  <div className="sd-form-body">
   <h3>Leave the technical bit to IT</h3>
   <p>Send the instructions to the person who manages your domain. You can return to this setup at any time.</p>
   <LabelInput type="email" label="IT contact email" fullWidth size="app" density="standard" locked={!!disabled||!!busy} value={recipient} invalid={touched&&!valid} describedBy={touched&&!valid?id:undefined} onBlur={()=>touch(true)} onChange={e=>edit(e.target.value.toLowerCase().trim())}/>
   {touched&&!valid&&<p id={id} role="alert">Enter a valid email address.</p>}
   {handoffError&&<Recovery title="Instructions not confirmed">{handoffError}</Recovery>}
   {done?<Reveal><div className="sd-group" role="status">
     <strong className="fa-ok"><CheckCircle weight="fill" size={17}/>Submitted for sending</strong>
     <p>Once your IT contact has saved the records, return to check the domain.</p>
     {onVerify&&<div><Button type="button" variant="secondary" onClick={onVerify}>Go to verification</Button></div>}
    </div></Reveal>:<div><Button type="submit" variant="accountPrimary" loading={busy==="it"} disabled={disabled||!!busy||!valid}>Send instructions<ArrowRight size={15}/></Button></div>}
  </div>
 </form>
}

const tasks=["Find DNS","Add records","Verify"] as const;
type Activity=typeof tasks[number];
export function DomainGuide({domain,check,send,demo,busy,result,error,disabled,handoffError}:Props){
 const [provider,choose]=useState(demo==="Provider selected"?"Cloudflare":demo==="Provider unknown"?"Other / not sure":"");
 const [hand,open]=useState(!!demo?.startsWith("IT "));
 const [task,change]=useState<Activity>(result||error||demo==="DNS ready"?"Verify":demo==="Long DNS values"||demo==="Resumed domain"||demo==="DNS generated"||demo==="DNS collection"?"Add records":"Find DNS");
 const [visited,visit]=useState<Activity[]>([task]);
 const focus=useRef<HTMLDivElement>(null);
 function navigate(next:Activity){
  open(false);change(next);visit(list=>list.includes(next)?list:[...list,next]);
  requestAnimationFrame(()=>{
    const el=focus.current;
    el?.focus({preventScroll:true});
    if(el&&el.getBoundingClientRect().top<70)el.scrollIntoView({block:"start",behavior:"instant"});
  });
 }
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

 const safety=<div className="sd-safety"><Info size={17}/><p><strong>Keep existing email and website records.</strong> If a name is already in use, check with IT before making changes.</p></div>;
 const verify=()=>navigate("Verify");
 return <div className="sd-domain" ref={focus} tabIndex={-1} data-activity={hand?"IT":task}>
   <div className="sd-toolbar">
    <nav aria-label="Domain setup" className="sd-steps">
     {tasks.map((item,i)=><button type="button" className="hw-quiet" key={item} aria-current={!hand&&item===task?"step":undefined} data-visited={visited.includes(item)} onClick={()=>navigate(item)}>
      <span>{i+1}</span>{item}
      {visited.includes(item)&&(hand||item!==task)&&<span className="sr-only">Previously viewed</span>}
     </button>)}
    </nav>
    {usable&&<Button variant="secondary" size="sm" disabled={disabled} onClick={()=>open(!hand)}>{hand?<><ArrowLeft size={15}/>Back to setup</>:<><EnvelopeSimple size={16}/>Ask IT for help</>}</Button>}
   </div>
   {!usable&&<Recovery title="Incomplete DNS records">Reload the configuration before sharing it.</Recovery>}
   <div hidden={!hand} className="sd-hand-wrap">{usable&&<ITInstructions {...{domain,busy,send,handoffError,demo,disabled}} onVerify={verify}/>}</div>
   <div hidden={hand}>
    <Reveal key={task}>
     {task==="Find DNS"?<div className="sd-find">
       <div className="sd-group"><h3>Find your DNS settings</h3>{guidance}</div>
       <div className="sd-group fg-surface-inset sd-note">
        <strong>In your domain account</strong>
        <p>Choose Add record. You’ll copy the type, host and target for each sending record, then save it with your provider.</p>
        {safety}<div><Button variant="accountPrimary" onClick={()=>navigate("Add records")}>Show records<ArrowRight size={15}/></Button></div>
       </div>
      </div>:<>
      {task==="Add records"?<>
        <div className="sd-group"><h3>Sending records for {domain.domain}</h3>{safety}</div>
        <Disclosure label={provider?provider+" guidance":"Provider guidance"}>{guidance}</Disclosure>
        <RecordNavigator domain={{...domain,cnameRecords:sending}} all={demo==="DNS collection"} provider={provider} onVerify={verify}/>
        {routing.length>0&&<div className="sd-routing">
          <ArrowBendUpLeft size={19}/><div className="sd-group">
           <strong>Route replies through the subdomain</strong>
           <p>The MX record is required for replies through the listed subdomain. Sales Progressor checks it separately in the background. A successful sending check doesn’t confirm reply routing.</p>
           <Disclosure label="Show MX settings">
            <p>Confirm the priority with your DNS administrator. Sales Progressor doesn’t supply a priority or check it.</p>
            <RecordCollection domain={{...domain,cnameRecords:routing}}/>
           </Disclosure>
          </div>
        </div>}
      </>:<>
        <VerificationResult domain={domain} result={result} error={error} checking={busy==="dns"} actions={
         <div className="fa-actions"><Button variant="accountPrimary" onClick={check} loading={busy==="dns"} disabled={disabled}>Check DNS records</Button>
          <Button variant="secondary" onClick={()=>navigate("Add records")}>Review records</Button></div>}/>
        <div className="sd-support"><Troubleshooting/><Disclosure label={provider?provider+" guidance":"Provider guidance"}>{guidance}</Disclosure></div>
      </>}
     </>}
    </Reveal>
   </div>
 </div>
}
