"use client";

import {useRef} from "react";
import { useEffect,useState } from "react";
import {Select} from "@/components/ui/Select";
import {SenderArt} from "@/components/progression/SenderArt";
import {SenderConfirmation,SenderEnvelope,CurrentSender,SenderPaths,VerificationWalkthrough} from "@/components/progression/SenderPanels";
import {DnsRecord,ProviderGuide,RecordNavigator,RecordCollection,VerificationResult,ITInstructions} from "@/components/progression/SenderDNS";
import {senderFixture,sampleDomain} from "@/components/progression/sender-simulation";
import { Money } from "@/components/progression/AgencyPricing";
import { ClientSetting, SettingSwitch } from "@/components/progression/ClientSetting";
import { BusinessSalesActions } from "@/components/progression/BusinessSalesActions";
import { BringInSaleDrawer } from "@/components/progression/BringInSaleDrawer";
import { AddCardGateModal } from "@/components/progression/AddCardGateModal";
import { Button } from "@/components/arc/button/button";
import { sample } from "./ClientsSpecimen";
import { example, salesPreview, invoicePreview } from "./AgencySpecimen";
import { ClientTeamSpecimen } from "./ClientTeamSpecimen";
import { BusinessInvoicesSpecimen } from "./BusinessInvoicesSpecimen";
import { CollectionFooter, FollowUpLoading, ConnectionRequests, FutureClients, AgencyCard, CommercialPerformance, ClientFollowUp, ClientLoading, ClientsUnavailable, CommercialLoading, Mark, ExamplePortfolio, Amount } from "@/components/progression/FutureClients";
import { LivePortfolio, AgencyCardLoading, RemovedClients, AgenciesToolbar } from "@/components/progression/FutureClients";
import { DEFAULT_TIERS } from "@/lib/progression/client-fees";
import { ErrorState } from "@/components/futureglass/states";
import { FeeHelp } from "@/components/progression/ClientForm";
import { AgencyMeshMark } from "@/components/progression/AgencyMeshMark";
import { BrandColourInput } from "@/components/account/v2/BrandColourInput";
import { MailFrame, Help, EmailSkeleton } from "@/components/progression/BrandStudio";
import { BrandColorPicker } from "@/components/account/v2/BrandColorPicker";
import { CommercialContribution,ContributionLoading } from "@/components/progression/CommercialContribution";
import { AccountAccessLoading,AgencySetupUnavailable,AgencySetupLoading,BrandSample } from "@/components/progression/AgencySetup";
import { FirstSaleLoading, SaleUnavailable } from "@/components/progression/FirstSale";
import { SalePathways } from "@/components/progression/SalePathways";
import { FutureAgency, AgencyHeaderLoading, AgencyUnavailable, Income, type AgencyPanel, type Tab } from "@/components/progression/FutureAgency";
import {RecentSales,RecentProperty,SalesStatus,StatusDistribution} from "@/components/progression/AgencyRows";
import { AgencySales, SalesLoading } from "@/components/progression/AgencySales";
import { type PerformanceData, exchangeTargetDays, ExchangePerformance, ExchangeDuration, SaleOutcomes } from "@/components/progression/ExchangeInstrument";
import type { BrandTab } from "@/components/progression/AgencyBrand";
import type { ClientExample } from "./client-library";

import { StatePicker } from "./HubCardSpecimens";
import { useClientReducedMotion } from "@/components/progression/useClientMotion";
import { CaretRight, Check, PaperPlaneTilt } from "@phosphor-icons/react";
import { ReplayPreview } from "./ReplayPreview";

const families:Record<string,string[]>={
 "Sender management":["Platform default","Agency default","Missing branding","Long address","Partial information"],
 "Method and address":["Choose method","Address entry","Invalid address","Domain entry"],
 "Email verification":["Pending verification","Invalid link","Verification processing","Verification failed","Resend failure"],
 "Domain setup":["DNS generated","DNS collection","Provider selected","Provider unknown","Long DNS values","Resumed domain"],
 "DNS checks":["DNS ready","DNS pending","Partial DNS","DNS failure"],
 "IT handoff":["IT handoff","IT failure","IT submitted"],
 "Active and replacement":["Verified","Replacing sender","Activation required","Domain active"],
 "Permissions":["Read only","Restricted","Expired session"],
 "Loading and recovery":["Loading","DNS loading","Refreshing","Unavailable"]
};
function SenderScenario({state,set}:{state:string;set:(s:string)=>void}){
 const group=Object.keys(families).find(k=>families[k].includes(state))!;
 const options=(a:string[])=>a.map(value=>({label:value,value}));
 return <div className="flex flex-wrap gap-2">
  <div style={{width:240,maxWidth:"100%"}}><Select label="Setup family" height={42} value={group} options={options(Object.keys(families))} onChange={key=>set(families[key][0])}/></div>
  <div style={{width:240,maxWidth:"100%"}}><Select label="Scenario" height={42} value={state} options={options(families[group])} onChange={set}/></div>
 </div>
}

function SenderPart({part,state}:{part:string;state:string}){
 const [provider,choose]=useState(state==="Provider selected"?"Cloudflare":state==="Provider unknown"?"Other / not sure":"");
 const [link,paste]=useState("");
 const [busy,work]=useState("");
 const [path,select]=useState("");
 const [verified,confirm]=useState(false);
 const [failed,fail]=useState(state==="IT failure");
 const name="Riverside Estates",data=senderFixture(state,name),domain=data.domain??sampleDomain();
 const sending={...domain,cnameRecords:domain.cnameRecords.filter(r=>r.type!=="mx")};
 const logo=<Mark name={name} url="/clients-preview/riverside.png"/>;
 async function simulate(task:string){work(task);await new Promise(r=>setTimeout(r,650));work("");if(task==="confirm-link")confirm(true);fail(false);return true}
 return <div className="fa-root"><div className="fa-brand fa-panel fg-surface"><div className="sd-root">
 {part==="SenderArt"?<SenderArt kind={state==="Inbox"?"inbox":state==="Domain"?"domain":state==="Handoff"?"handoff":"verify"} checking={state==="Checking"} confirmed={state==="Confirmed"}/>:part==="SenderConfirmation"?<SenderConfirmation data={data}/>:part==="SenderEnvelope"?<SenderEnvelope data={data} logo={logo}/>:
 part==="CurrentSender"?<CurrentSender data={data} logo={logo} expanded={state==="Expanded"}/>:
 part==="SenderPaths"?<><SenderPaths disabled={state==="Disabled"} select={select}/>{path&&<p role="status">{path==="single"?"Inbox":"Domain"} selected in this example</p>}</>:
 part==="VerificationWalkthrough"?verified?<strong className="fa-ok">Address verified in this example</strong>:<VerificationWalkthrough demo={state} link={link} paste={paste} error={state==="Invalid link"&&!link?"Copy the entire link behind the Verify button.":""} blocked={!!busy||state==="Verification processing"} busy={state==="Verification processing"?"confirm-link":busy} verify={()=>void simulate("confirm-link")} resend={()=>void simulate("resend")}/>:
 part==="RecordNavigator"?<RecordNavigator domain={sending} all={state==="View all"}/>:
 part==="RecordCollection"?<RecordCollection domain={sending}/>:
 part==="VerificationResult"?<VerificationResult domain={domain} result={state==="DNS ready"?"":state} error={state==="DNS failure"?"We couldn’t reach the verification service.":""} checking={state==="Checking"}/>:
 part==="ProviderGuide"?<ProviderGuide provider={provider} choose={choose} zone={domain.domain} disabled={false}/>:
 <ITInstructions domain={domain} busy={busy} send={()=>simulate("it")} handoffError={failed?"We couldn’t confirm the instruction email.":""} demo={state}/>}
 </div></div></div>;
}

export function ClientCardSpecimen({entry}:{entry:ClientExample}){
  const [state,set]=useState<string>(entry.states[0]);
  const [mobile,size]=useState(false);
  const [width,resize]=useState(0);
  const [version,reset]=useState(0);
  const animate=["performance","amount","income","outcomes","duration","exchange","band","status","recent","recentRow","salesOverview","ledger","contribution","pending"].includes(entry.part);
  // AnimatedNumber snaps on mount. On a deliberate replay, render another
  // valid example for one frame, then let the production renderer retarget.
  const [from,seed]=useState<string>();
  const reduced=useClientReducedMotion();
  function replayTransition(){
    if(!animate||reduced)return;
    if(entry.part==="pending"){seed(state==="Connected"?"Setup pending":"Connected");return}
    const alternate=entry.states.find(s=>s!==state&&["Zero fees","Zero values","Small share","Long exchange","Historical","Large","Mixed portfolio","Established","Known","Half","Active only"].includes(s));
    seed(alternate);
  }
  useEffect(()=>{
    if(!from)return;
    let finish=0;
    const start=requestAnimationFrame(()=>{finish=requestAnimationFrame(()=>seed(undefined))});
    return ()=>{cancelAnimationFrame(start);cancelAnimationFrame(finish)};
  },[from,version]);
  const content=<div key={animate?entry.id:state+version} className="min-w-0" data-appearance="futureglass" style={{maxWidth:["identity","setup","launch","firstPair","salePaths","duration","exchange","outcomes","band","status","recent","recentRow","salesOverview","pending","contribution","sender","senderJourney","dnsValue","SenderArt","SenderConfirmation","SenderEnvelope","CurrentSender","SenderPaths","VerificationWalkthrough","RecordNavigator","RecordCollection","VerificationResult","ProviderGuide","ITInstructions"].includes(entry.part)?width||undefined:mobile?350:undefined,marginInline:"auto"}}>
    <ClientFixture part={entry.part} state={from??state} retry={()=>set(entry.states[0])}/>
  </div>;
  const replay=animate||["senderJourney","dnsValue","SenderArt","SenderConfirmation","SenderEnvelope","CurrentSender","SenderPaths","VerificationWalkthrough","RecordNavigator","RecordCollection","VerificationResult","ProviderGuide","ITInstructions"].includes(entry.part)||["launch","firstPair","salePaths","setup","brandSample","studioColour","identity","follow","requests","illustration","hero","archiveTrigger","archiveDrawer","agency","livePortfolio","collection","properties","branding","sender","replies","signature","frame","invoice"].includes(entry.part);
  return <>
    <div className="flex flex-wrap items-center gap-2">
      {entry.part==="sender"?<SenderScenario state={state} set={set}/>:entry.states.length>1&&<StatePicker label={entry.title+" example"} options={entry.states} value={state} onChange={value=>{seed(undefined);set(value)}}/>}
      {["identity","setup","launch","firstPair","salePaths","duration","exchange","outcomes","band","status","recent","recentRow","salesOverview","pending","contribution","sender","senderJourney","dnsValue","SenderArt","SenderConfirmation","SenderEnvelope","CurrentSender","SenderPaths","VerificationWalkthrough","RecordNavigator","RecordCollection","VerificationResult","ProviderGuide","ITInstructions"].includes(entry.part)?<div className="flex flex-wrap items-center gap-2">
        {[0,320,389,390,391,520,679,680,681,980].map(px=><Button key={px} size="xs" variant={width===px?"secondary":"ghost"} aria-pressed={width===px} onClick={()=>resize(px)}>{px?px+"px":"Full width"}</Button>)}
      </div>:<Button size="xs" variant="secondary" aria-pressed={mobile} onClick={()=>size(!mobile)}>{mobile?"Full width":"Mobile"}</Button>}
      {!replay&&<Button size="xs" variant="ghost" onClick={()=>reset(v=>v+1)}>Reset</Button>}
    </div>
    {replay?<ReplayPreview onReplay={replayTransition}>{content}</ReplayPreview>:content}
  </>;
}

export function ContextualPillExample(){
  const [phase,set]=useState<"ready"|"sending"|"failed"|"retrying"|"sent">("ready");
  const busy=phase==="sending"||phase==="retrying";
  useEffect(()=>{
    if(!busy)return;
    const timer=setTimeout(()=>set(phase==="sending"?"failed":"sent"),1200);
    return ()=>clearTimeout(timer);
  },[phase,busy]);
  const [preview,show]=useState("");
  return <div className="grid grid-cols-1 gap-4 min-w-0" data-appearance="futureglass">
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="contextual" size="sm" onClick={()=>show("Pricing preview")}>Set pricing<CaretRight data-chevron="" size={13}/></Button>
      <Button variant="contextual" size="sm" onClick={()=>show("Access preview")}>Review access</Button>
      <Button variant="contextual" size="sm" disabled>Review plan</Button>
    </div>
    <div className="fg-surface-inset flex flex-wrap items-center gap-3 rounded-xl p-3">
      {(["xs","sm","md","lg"] as const).map(size=><Button variant="contextual" key={size} size={size} onClick={()=>show(size+" preview")}>Review plan<CaretRight data-chevron="" size={13}/></Button>)}
      <Button variant="contextual" size="sm" onClick={()=>show("Billing preview")}>Review payment method and billing details<CaretRight data-chevron="" size={13}/></Button>
    </div>
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="contextual" size="sm" loading={busy} aria-disabled={phase==="sent"} onClick={()=>{
        if(!busy&&phase!=="sent")set(phase==="failed"?"retrying":"sending");
      }}>{phase==="sent"?<><Check size={15}/>Link sent</>:phase==="failed"||phase==="retrying"?"Retry":<><PaperPlaneTilt size={15}/>Resend link</>}</Button>
      {phase==="failed"&&<span role="alert">Couldn’t send the example link.</span>}
      {phase==="sent"&&<Button variant="ghost" size="sm" onClick={()=>set("ready")}>Reset</Button>}
    </div>
    {preview&&<small role="status">{preview}</small>}
  </div>;
}

function FollowUpExample({state,retry}:{state:string;retry:()=>void}){
  const [step,advance]=useState(0);
  const [destination,preview]=useState("");
  const mixed=["Mixed requirements","Business and agencies","Refreshing","Read only","Partial information"].includes(state);
  const single=["Pricing required","Two requirements","Resolve requirements","Long agency name","Missing branding"].includes(state);
  const data=sample(mixed?"Mixed portfolio":state==="Large portfolio"?"Large":state==="Historical only"?"Historical only":state==="Restricted"?"Restricted":single?"Setup pending":"Active");
  const first=data.clients[0];
  if(first.portfolio){
    if(state==="Pricing required")first.pending=false;
    if(state==="Invitation expired"||state==="Setup pending"){
      first.pending=true;
      first.portfolio.expired=state==="Invitation expired";
    }
    if(state==="Long agency name")first.name="Riverside Estates and Country Homes Partnership, North West London";
    if(state==="Missing branding")first.logoUrl=null;
    if(state==="Resolve requirements"){
      if(step>0)first.portfolio.pricing={type:"flat",pence:35000};
      if(step>1)first.pending=false;
    }
    if(state==="Partial information")first.portfolio=undefined;
  }
  const gate={needsCard:state==="Payment method required"||state==="Business and agencies",salesNotice:state==="Plan paused"?{title:"Adding sales is paused",body:"A payment is overdue. Update your card to start adding sales again."}:null};
  return <div className="cp-root cp-dialog" style={{maxWidth:560}}>
    {state==="Loading"?<FollowUpLoading/>:<ClientFollowUp data={data} gate={gate} readonly={state==="Read only"||state==="Restricted"} preview={preview} unavailable={state==="Unavailable"} retry={retry} refreshing={state==="Refreshing"}/>}
    {destination&&<small role="status">Preview · {destination}</small>}
    {state==="Resolve requirements"&&<div><Button variant="secondary" onClick={()=>{preview("");advance((step+1)%3)}}>{["Simulate pricing saved","Simulate setup completed","Reset example"][step]}</Button></div>}
  </div>
}

function RequestExample({state,retry}:{state:string;retry:()=>void}){
  const [resolved,resolve]=useState(false);
  const example=(i:number)=>({
    id:"in-"+i,agencyId:"example-"+i,createdAt:new Date(Date.UTC(2026,11,8+i,12)),
    agencyName:state==="Long name and message"?"Riverside Estates and Country Homes Partnership, North West London":i===0?"Riverside Estates":i===1?"Birchwood Homes":"Example Estates "+(i+1),
    logoUrl:state==="Missing branding"?null:["/clients-preview/riverside.png","/clients-preview/birchwood.png"][i]??null,
    message:state==="No message"?null:state==="Long name and message"?"We’re looking for support with our new instructions and the sales already in progress. Could we discuss how you handle longer chains, weekly updates and handovers between our branches?":i%2?null:"Can you help with our new sales?"
  });
  const incoming=resolved||["Empty","Sent only"].includes(state)?[]:Array.from({length:state==="Large collection"?16:state==="Mixed requests"?2:state==="Drawer retry"?3:1},(_,i)=>example(i));
  const pending=["Incoming only","Empty","Resolved elsewhere"].includes(state)?[]:Array.from({length:state==="Large collection"?12:state==="Drawer retry"?3:1},(_,i)=>({
    ...example(i),id:"out-"+i,agencyId:"sent-"+i,agencyName:i?"Cedar Property "+(i+1):"Maple & Co",
    logoUrl:state==="Missing branding"||i?null:"/clients-preview/maple.png",message:null
  }));
  return <div className="cp-root cp-dialog" style={{maxWidth:610}}>
    {state==="Resolved elsewhere"&&<Button variant="secondary" disabled={resolved} onClick={()=>resolve(true)}>Simulate resolution elsewhere</Button>}
    <ConnectionRequests {...{incoming,pending,retry}} loading={state==="Loading"} refreshing={state==="Refreshing"} requestsUnavailable={state==="Unavailable"}
      demo={state==="Read only"?"readonly":state==="Failure then retry"||state==="Drawer retry"?"failure":"ready"}/>
  </div>;
}

function AgencyExample({state,retry}:{state:string;retry:()=>void}){
  const [notice,preview]=useState("");
  const [step,next]=useState(0);
  const lifecycle=state==="First sale transition";
  const source=lifecycle?["Setup pending","Ready · setup pending","Active"][step]:
    state==="Active"||state==="Multiple people"?"Mixed portfolio":
    state==="Percentage"?"Partial":state==="Missing contact"?"Missing details":
    ["Single active agency","Tiered","Independent","Bright branding","Dark branding","Long name","Missing branding","Failed logo","Missing prices","Large counts","Plan paused","Card required","Read only","Refreshing","All exchanged"].includes(state)?"Active":state;
  const data=sample(source);
  const client=data.clients[0];
  const info=client.portfolio;
  if(info){
    if(state==="Tiered")info.pricing={type:"tiered",bands:DEFAULT_TIERS};
    if(state==="Independent")info.managed=false;
    if(state==="Missing prices"){info.missingPrices=client.active;client.pipelinePence=0}
    if(state==="All exchanged"){info.unexchanged=0;info.expectedPence=0;client.exchanged=client.active}
    if(state==="Large counts"){client.active=1250;client.exchanged=10345;info.unexchanged=1250;client.pipelinePence=40625000000;info.expectedPence=43750000}
    if(state==="Bright branding")info.brandColor="#ffff00";
    if(state==="Dark branding")info.brandColor="#070710";
    if(lifecycle&&step===2){client.active=1;client.exchanged=0;client.pending=true;info.unexchanged=1;info.expectedPence=35000;client.pipelinePence=32500000}
  }
  if(state==="Long name")client.name="Riverside Estates and Country Homes Partnership, North West London";
  if(state==="Missing branding")client.logoUrl=null;
  if(state==="Failed logo")client.logoUrl="data:image/png;base64,AA==";
  if(state==="Restricted"){client.pipelinePence=0;client.email=null}
  const total=state==="Large counts"?2050:lifecycle?client.active:data.totals.activeSales;
  const gate={needsCard:state==="Card required",salesNotice:state==="Plan paused"?{title:"Adding sales is paused"}:null};
  return <div className="cp-root cp-dialog" style={{maxWidth:500}}>
    {lifecycle&&<div><Button variant="secondary" onClick={()=>{preview("");next((step+1)%3)}}>{["Simulate pricing saved","Simulate first sale added","Reset example"][step]}</Button></div>}
    {state==="Loading"?<AgencyCardLoading/>:state==="Unavailable"?<div className="cp-agency fg-surface"><ErrorState onRetry={retry}/></div>:
      <AgencyCard client={client} total={total} gate={gate} readonly={state==="Read only"||state==="Restricted"} preview={preview}/>}
    {state==="Refreshing"&&<small role="status">Refreshing clients…</small>}
    {notice&&<small role="status">Preview · {notice}</small>}
  </div>;
}

function ArchiveExample({state,trigger}:{state:string;trigger:boolean}){
  const [resolved,setResolved]=useState<string[]>([]);
  const [available,recover]=useState(state!=="Unavailable");
  const failed=useRef(false);
  const [query,search]=useState("");
  if(state==="Restricted")return <p>Removed clients are hidden for this access level.</p>;
  const seeds=sample("Mixed portfolio").clients;
  const count=state==="Empty"?0:state==="Large collection"?48:state==="Large count"?1250:
    ["One agency","Final reinstatement","No active agencies"].includes(state)?1:6;
  const rows=Array.from({length:count},(_,i)=>{
    const source=seeds[i%seeds.length];
    return {...source,agencyId:"old-"+i,linkId:"archive-"+i,removed:true,active:0,portfolio:undefined,
      removedAt:i===4?undefined:new Date(Date.UTC(2026,10,25-i)).toISOString(),
      name:i===3?"Vale Residential and Country Homes Partnership, Greater Manchester":source.name+(i>=6?" "+(i+1):""),
      logoUrl:i===2?"data:image/png;base64,AA==":source.logoUrl,hasSales:i%3===0,
      contact:i===4?null:source.contact,email:i===4?null:source.email};
  }).filter(row=>!resolved.includes(row.linkId));
  const archive=<RemovedClients rows={rows} readonly={state==="Read only"} preview={()=>{}}
    refreshing={state==="Refreshing"} retry={available?undefined:()=>recover(true)} loading={state==="Loading"}
    initialQuery={state==="Matching search"?"Riverside":state==="No matches"?"Ocean":""}
    confirmFirst={["Confirm or cancel","Processing","Failure then retry","Resolved elsewhere","Final reinstatement"].includes(state)}
    simulate={async row=>{
      await new Promise(resolve=>setTimeout(resolve,state==="Processing"?3000:500));
      if(state==="Failure then retry"&&!failed.current){failed.current=true;return "failure"}
      setResolved(ids=>[...ids,row.linkId]);
      return state==="Resolved elsewhere"?"elsewhere":"success";
    }}/>;
  return <div className="cp-root cp-dialog">
    {trigger?<AgenciesToolbar archive={archive} query={query} search={search} searchable={state==="Toolbar"}/>:<div>{archive}</div>}
  </div>;
}

function ClientFixture({part,state,retry}:{part:string;state:string;retry:()=>void}){
  const [notice,preview]=useState("");
  const [colour,change]=useState(state==="Light colour"?"#efdbac":"#346796");
  const [enabled,toggle]=useState(state!=="Off");
  const [amount,update]=useState(state==="Blank"?NaN:state==="Zero"?0:35000);
  const [open,show]=useState(false);
  const readonly=state==="Read only"||state==="Restricted";
  const data=sample(state==="No sales"?"Ready for first sale":state==="Read only"?"Mixed portfolio":state==="One active agency"?"Active":state);
  if(["recent","status","band","recentRow"].includes(part))return <RowExample part={part} state={state} retry={retry}/>;
  if(part==="performance"){
    if(state==="Long names")data.clients[0].name="Riverside Estates and Country Homes Partnership";
    if(state==="Zero fees")for(const row of data.clients){
      if(row.portfolio){row.portfolio.expectedPence=0;row.portfolio.missingFees=0}
    }
  }
  const firstSale=part==="launch"||part==="firstPair";
  const gate={needsCard:state==="Card required"||state==="Pricing and billing",salesNotice:state==="Plan paused"?{title:"Adding sales is paused",body:"A payment is overdue. Update your card to start adding sales again.",actionHref:"/agent/settings/billing",actionLabel:"Update card"}:null};
  if(firstSale&&["Loading","Ready loading"].includes(state))return <div className="fa-root"><FirstSaleLoading ready={state==="Ready loading"}/></div>;
  if(firstSale&&state==="Unavailable")return <div className="fa-root"><SaleUnavailable retry={retry}/></div>;
  const first=part==="hero"||state==="First use";
  if(part==="archiveTrigger"||part==="archiveDrawer")return <ArchiveExample state={state} trigger={part==="archiveTrigger"}/>;
  if(part==="agency")return <AgencyExample state={state} retry={retry}/>;
  if(part==="follow")return <FollowUpExample state={state} retry={retry}/>;
  if(part==="requests")return <RequestExample state={state} retry={retry}/>;
  const demo=state==="Failure then retry"?"failure":state==="Invitation failed"?"partial":readonly?"readonly":"ready";
  if(part==="setting"||part==="saveSetting"){
    const row=<SettingSwitch label="Weekly updates" detail="Send weekly updates to clients." checked={enabled} onChange={toggle} disabled={["Disabled","Locked","Pending"].includes(state)}/>;
    return part==="setting"?row:<ClientSetting title="Automation" busy={state==="Pending"} disabled={state==="Disabled"} submit={()=>preview("Example saved locally.")}>{row}{notice}</ClientSetting>;
  }
  if(part==="money")return <Money label="Fee per sale" value={amount} change={update} locked={state==="Locked"}/>;
  if(part==="saleEntry")return <div className="fa-root">
    <BusinessSalesActions future compact={state==="Compact"} demo={preview} {...gate} agencyId="example" publishableKey="" milestoneDefinitions={[]} migrationWindow={{open:state==="Import open"||state==="Compact",hoursLeft:24,everStarted:true}}/>
    {notice&&<span role="status">{notice}</span>}
  </div>;
  if(part==="importSale"||part==="payment")return <>
    <Button variant="secondary" onClick={()=>show(true)}>{part==="payment"?"Review billing prompt":"Bring in a sale"}</Button>
    {open&&(part==="payment"?<AddCardGateModal demo glass publishableKey="" notice={gate.salesNotice} onClose={()=>show(false)}/>:
      <BringInSaleDrawer demo={demo==="failure"?"failure":"ready"} glass agencyId="example" hoursLeft={24} milestoneDefinitions={[]} onClose={()=>show(false)}/>)}
  </>;
  function portfolio(){
    switch(part){
      case "previewFooter":return <CollectionFooter shown={state==="Agencies"?3:2} total={16} label={state.toLowerCase()} onOpen={()=>preview("View all "+state.toLowerCase())}/>;
      case "performance":
        if(state==="Loading")return <CommercialLoading/>;
        if(state==="Unavailable")return <ClientsUnavailable retry={()=>preview("Retry requested.")}/>;
        return <CommercialPerformance data={data}/>;
      case "illustration":return <div className="cp-root"><section className="cp-hero fg-surface" style={{gridTemplateColumns:"1fr"}}><ExamplePortfolio/></section></div>;
      case "livePortfolio":{
        const active=state==="Historical only"?0:state==="Small share"?1:state==="Large counts"?1250:28;
        const total=state==="Single active agency"?active:state==="Large counts"?2050:57;
        const colour=state==="Bright branding"?"#ffff00":state==="Dark branding"?"#080810":state==="No branding"?null:"#35669d";
        return <div style={{maxWidth:460}}><LivePortfolio {...{active,total,colour,preview}} name="Riverside Estates" href="#clients-agency" exchanged={19}/></div>;
      }
      case "mark":return <Mark name="Riverside Estates" url={state==="Logo"?"/clients-preview/riverside.png":null}/>;
      case "mesh":return <AgencyMeshMark glass name={state==="Short name"?"Vale":"Riverside Estate Agents"} size={48}/>;
      case "help":return <FeeHelp/>;
      case "amount":return <Amount kind="fee" count={4} pence={state==="Zero fees"||state==="Missing fees"?0:70000} missing={state==="Missing fees"?4:state==="Partial data"?2:0}/>;
      case "hero":case "form":case "header":case "collection":{
        if(state==="Loading")return <ClientLoading first={first}/>;
        if(state==="Unavailable")return <ClientsUnavailable retry={retry}/>;
        if(part==="collection"){
          const portfolio=state==="One agency"?sample("Active"):state==="Small portfolio"?sample("Portfolio"):data;
          if(state==="Mixed portfolio"){
            const tiered=portfolio.clients[3].portfolio;
            if(tiered)tiered.pricing={type:"tiered",bands:DEFAULT_TIERS};
            const history=sample("Historical only").clients[0];
            portfolio.clients.push({...history,linkId:"history",agencyId:"history",name:"Cedar Property",logoUrl:null,contact:"Casey Jones"});
            portfolio.totals.agencies++;
          }
          return <FutureClients demoCard="collection" demo={demo} data={portfolio} gate={gate}/>;
        }
        return <FutureClients demoCard={part} demo={demo} data={first?{...data,clients:[],totals:{agencies:0,activeSales:0,pipelinePence:0,exchangedThisMonth:0}}:data}/>;
      }
    }
  }
  const client=portfolio();
  if(client){
    if(client.type===FutureClients)return client;
    return <div className="cp-root">{client}{notice&&<small role="status">{notice}</small>}</div>;
  }
  if(part==="issuedInvoices")return <BusinessInvoicesSpecimen state={state}/>;
  if(["businessIdentity","team","vat","billingPoint","schedule","automation"].includes(part)||state==="Business settings")
    return <ClientTeamSpecimen part={part} state={state}/>;
  const channels:Record<string,BrandTab>={branding:"Identity",sender:"Sender",replies:"Replies",signature:"Sign-off"};
  if(["SenderArt","SenderConfirmation","SenderEnvelope","CurrentSender","SenderPaths","VerificationWalkthrough","RecordNavigator","RecordCollection","VerificationResult","ProviderGuide","ITInstructions"].includes(part))return <SenderPart part={part} state={state}/>;
  if(part==="dnsValue"){
    const zone=state==="Long host"?"residential-property-management.north-west.example.test":"example.test";
    const record=sampleDomain(zone).cnameRecords[state==="MX"?3:1];
    return <div className="fa-root"><div className="fa-brand fa-panel fg-surface"><div className="sd-root sd-records"><DnsRecord record={record} zone={zone} index={1}/></div></div></div>;
  }
  const brandTab=part==="senderJourney"?"Sender":channels[part];
  if(part==="setup"&&state==="Unavailable")return <div className="fa-root"><AgencySetupUnavailable retry={retry}/></div>;
  if(part==="setup"&&["Loading","Compact loading"].includes(state))return <div className="fa-root"><AgencySetupLoading compact={state==="Compact loading"}/></div>;
  if(part==="studioColour")return <PickerExample state={state}/>;
  if(part==="brandSample"){
    const agency=example(state==="Default"?"New agency":"Established");
    return <div style={{maxWidth:480}}><BrandSample name={agency.name} brand={agency.branding} studio={state!=="Standard studio"}/></div>;
  }
  if(part==="identity"&&state==="Loading")return <div className="fa-root"><AgencyHeaderLoading/></div>;
  if(["exchange","duration","outcomes"].includes(part)){
    const d=performanceExample(state);
    const loading=state==="Loading";
    return <div className="fa-root">{part==="duration"?<ExchangeDuration d={d} loading={loading}/>:part==="outcomes"?<SaleOutcomes d={d} loading={loading}/>:
      <ExchangePerformance d={d} loading={loading} refreshing={state==="Refreshing"} restricted={state==="Restricted"} unavailable={state==="Unavailable"} retry={retry}/>}</div>;
  }
  if(part==="contribution"){
    if(state==="Restricted")return <div className="fa-root"><p>Commercial contribution is hidden when financial access is restricted.</p></div>;
    if(state==="Loading")return <div className="fa-root"><ContributionLoading/></div>;
    if(state==="Unavailable")return <div className="fa-root"><CommercialContribution d={example("Established")} unavailable retry={retry} pricing={()=>{}} fees={()=>preview("Fees & invoices")}/>{notice&&<p>Preview · {notice}</p>}</div>;
  }
  if(part==="pending"&&["Unavailable","Loading"].includes(state))return <div className="fa-root"><section className="fa-panel fg-surface fa-setup">
    {state==="Loading"?<AccountAccessLoading/>:<ErrorState onRetry={retry}/>}</section></div>;
  if(!brandTab&&state==="Loading")return <SalesLoading/>;
  if(!brandTab&&state==="Unavailable")return <AgencyUnavailable retry={retry}/>;
  const mode=state.replace(/ editor$/,"");
  const d=part==="salesOverview"?rowData(mode):part==="properties"?salesPreview(mode):example(
    state==="Archived without sales"?"No sales":state==="Action fails"&&["former","colleagues","relationship"].includes(part)?"Historical":mode);
  if(firstSale){
    const fresh=["New agency","Pricing required","Pricing and billing","Invalid pricing","Editor opened","Initial save fails","Long agency name"].includes(state);
    const ex=example(fresh?"New agency":["Percentage","Tiered","Tenure","Independent","Historical","Zero fees"].includes(state)?state:"No sales");
    Object.assign(d,ex);
    if(state==="Historical"||notice==="Example sale created"){
      if(state!=="Historical")d.sales=example("Established").sales.slice(0,1);
      return <div className="fa-root"><RecentSales d={d} go={()=>preview("Sales")} preview={preview}/><small>{notice==="Sales"?"Sales preview":"Established overview preview"}</small></div>;
    }
    d.sales=[];
    if(state==="Pricing agreed"){d.pending=true;d.people[0].pending=true}
    if(state==="Invalid pricing")d.invalidPricing=true;
    if(state==="Long agency name")d.name="Riverside Residential Sales and Country Property Partnership of Greater Manchester";
    if(state==="Large fees")d.feeModel={type:"tenure",freeholdPence:12800000,leaseholdPence:15400000};
    if(state==="Extensive tiers")d.feeModel={type:"tiered",bands:Array.from({length:16},(_,i)=>({uptoPence:i===15?null:(i+1)*10000000,pence:25000+i*5000}))};
    if(state==="Restricted financial access")d.feeModel=null;
  }
  if(part==="pending"||part==="salesOverview"&&["Setup pending","Expired invitation","Connected"].includes(state)){
    const record=example(["Connected","Independent"].includes(state)?state:"Setup pending");
    Object.assign(d,{pending:record.pending,status:record.status,independent:record.independent,people:record.people});
    if(state==="No expiry")d.people[0].inviteExpiresAt=null;
    if(state==="Expired invitation")d.people[0].inviteExpiresAt=Date.now()-86400000;
    if(state==="Long names")d.people[0].name="Alexandra Woodford-Hamilton";
    if(state==="Missing contact")d.people=[];
  }
  if(part==="contribution"||part==="salesOverview"){
    if(state==="Existing sales without pricing")d.feeModel=null;
    if(["Partial earned","Partial expected","Partial data","Missing fees"].includes(state)){
      const earned=state==="Missing fees"?2:state==="Partial expected"?0:1;
      const pipeline=state==="Missing fees"?2:state==="Partial earned"?0:1;
      d.feeGaps={earned,pipeline,pipelineSales:2,month:earned?1:0,monthExchanges:1};
      d.fees={earnedPence:(2-earned)*35000,pipelinePence:(2-pipeline)*35000,thisMonthPence:earned?0:35000,avgPence:earned===2?null:35000};
    }
    if(state==="Large figures")Object.assign(d.fees,{earnedPence:12456789012,pipelinePence:8034091765});
    if(state==="All exchanged"){
      d.sales=d.sales.filter(s=>s.exchanged);
      Object.assign(d,{active:1,withdrawn:0,onHold:0});
      d.fees.pipelinePence=0;
    }
  }
  if(part==="sender"&&state==="Missing branding")d.logoUrl=null;
  if(part==="setup"){
    if(!["Established","No sales","Independent","Read only","Restricted"].includes(state)){
      Object.assign(d,example(["New agency","Uploading","Upload failure","Invalid file","Colour picker","Unsaved colour","Saving","Save failure","Colour only"].includes(state)?"New agency":"Setup pending"));
      d.sales=[];
    }
    if(state==="Logo only")d.branding.theme=null;
    if(state==="Colour only")d.branding.theme={buttonColor:"#168874"};
    if(state==="Failed logo")d.logoUrl=d.branding.logoUrl="data:image/png;base64,AA==";
    if(state==="Wide logo")d.logoUrl=d.branding.logoUrl="data:image/svg+xml,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 40"><text x="5" y="30" font-size="26" fill="#36789c">Riverside Estates</text></svg>');
    if(state==="Missing contact")d.people=[];
    if(state==="Missing role")d.people[0].jobTitle=null;
    if(state==="Expired invitation")d.people[0].inviteExpiresAt=Date.now()-86400000;
    if(state==="Long names"){d.name="Riverside Residential and Country Homes Partnership";d.people[0].name="Alexandra Woodford-Hamilton"}
  }
  if(part==="identity"){
    if(["Editing","Validation","Processing","Failure and retry","Long names"].includes(state))Object.assign(d,example("Setup pending"));
    if(state==="Failed logo")d.logoUrl="data:image/png;base64,AA==";
    if(state==="Long names"){
      d.name="Riverside Residential and Country Homes Partnership, North West London";
      d.people[0].name="Alexandra Woodford-Hamilton";
    }
    if(state==="Missing contact"){d.people=[];d.contact=null;d.email=null}
    if(state==="Missing role")d.people[0].jobTitle=null;
    if(state==="Large team")d.people=Array.from({length:32},(_,i)=>i?{...d.people[1],id:"person"+i,name:"Team member "+i}:d.people[0]);
    if(state==="Restricted"){Object.assign(d,example("Independent"));d.people=[];d.contact=null;d.email=null}
    if(state==="Another agency"){d.agencyId="another";d.name="Vale Residential";d.logoUrl=null;d.people=d.people.slice(1)}
  }
  if(state==="Pricing agreed")Object.assign(d,example("No sales"),{pending:true});
  if(state==="One sale")d.sales=d.sales.slice(0,1);
  if(state==="Archived without sales")d.removed=true;
  if(state==="Independent pending")d.independent=d.pending=true;
  if(state==="Expired invitation"&&part!=="pending"&&part!=="salesOverview")d.people[2].inviteExpiresAt=Date.now()-86400000;
  if(state==="No director")d.people=d.people.filter(p=>p.role!=="director");
  function instrument(){
    switch(part){
      case "income":return <Income d={d} compact={state==="Compact"}/>;
      case "salePaths":return <SalePathways add={()=>preview("Add sale preview")} bring={state==="New sale only"?undefined:()=>preview("Bring in a sale preview")}/>;
      case "colour":return <BrandColourInput value={colour} onChange={change} label="Brand colour"/>;
      case "studioHelp":return <Help title={state}><p>{state==="Sender details"?"Riverside Estates":"replies@example.test"}</p></Help>;
      case "frame":return state==="Loading"?<EmailSkeleton/>:<MailFrame thumbnail={state==="Thumbnail"} edit={state==="Interactive"?preview:undefined} html="<h2>Riverside Estates</h2><p>Here’s your weekly update for 16 Oak Meadow.</p>"/>;
    }
  }
  const graphic=instrument();
  if(graphic)return <div className="fa-root">{graphic}{notice&&<small role="status">{notice}</small>}</div>;
  const rosterPart=part==="former"?"removed":part==="invite"?"colleagues":part==="directors"||part==="colleagues"?part:undefined;
  const panel:AgencyPanel=firstSale?"launch":rosterPart?"people":brandTab?"brand":part==="editor"?"pricing":part as AgencyPanel;
  const tab:Tab=firstSale&&["Editor opened","Initial save fails"].includes(state)?"Fees & invoices":panel==="people"||part==="directory"?"People":brandTab?"Branding":part==="properties"?"Sales":part==="report"?"Reports":part==="access"||part==="relationship"?"Access":["pricing","ledger","invoice","history"].includes(panel)?"Fees & invoices":"Overview";
  const historyRows=state==="History unavailable"?null:["November","October","September"].slice(0,state==="One invoice"?1:state==="No invoices"?0:3).map((month,i)=>({id:String(i),number:"INV-00"+(3-i),periodLabel:month+" 2026",totalPence:(i+1)*35000}));
  return <><FutureAgency key={part==="pending"&&["Processing","Invitation failure"].includes(state)?state:part} combined={part==="firstPair"} onPreview={preview} demoCard={part==="salesOverview"?undefined:panel} rosterPart={rosterPart} historyRows={historyRows} demo={state} initialTab={tab} detail={d}
    invoiceExample={invoicePreview(state)} brandTab={brandTab} emailStudio={state!=="Standard studio"}
    signature={{mode:state==="Custom"?"CUSTOM":state==="Signature image"?"IMAGE":"BASIC",signOff:"Kind regards,",source:"other",
      imageUrl:state==="Signature image"?"/clients-preview/riverside.png":null,
      customHtml:state==="Custom"?"<strong>Alex Taylor</strong><br/>Riverside Estates":null,
      previewHtml:state==="Missing signature"?"":"<strong>Alex Taylor</strong><br/>Riverside Estates",missing:[]}}
    salesActions={{...gate,publishableKey:"",milestoneDefinitions:[],migrationWindow:{open:state!=="Import closed",everStarted:true,hoursLeft:24},cardGatePreview:null}}/>
    {firstSale&&notice&&<div className="fa-root"><div className="fa-panel fg-surface">
      <strong>{notice} preview</strong>
      <p>No live changes will be made.</p>
      <div className="fa-actions"><Button variant="secondary" onClick={()=>preview("")}>Cancel</Button>
      {notice==="Add sale"&&<Button variant="accountPrimary" onClick={()=>preview("Example sale created")}>Simulate first sale</Button>}</div>
    </div></div>}
  </>;
}

export function WorkspacePreview({id,title,children}:{id:string;title:string;children:React.ReactNode}){
  const [open,setOpen]=useState(false);
  useEffect(()=>{
    function reveal(){
      if(location.hash==="#"+id)setOpen(true);
    }
    reveal();
    window.addEventListener("hashchange",reveal);
    return ()=>window.removeEventListener("hashchange",reveal);
  },[id]);
  return <details id={id} open={open} onToggle={e=>setOpen(e.currentTarget.open)} className="scroll-mt-24 space-y-3">
    <summary className="cursor-pointer text-sm font-semibold">{title}</summary>
    {open&&children}
  </details>;
}

function PickerExample({state}:{state:string}){
  const [value,change]=useState(state==="Light"?"#FAFAFA":state==="Dark"?"#121212":"#346796");
  return <div style={{maxWidth:380}}><BrandColorPicker value={value} onChange={change}/></div>;
}

// Synthetic aggregates use the same non-draft denominator as the agency service.
// Large examples need no fake property list.
function performanceExample(state:string):PerformanceData{
  const exampleCounts:Record<string,[number,number,number]>={
    "Small sample":[1,1,0],"Large sample":[12864,9750,1326],
    "No exchanges":[6,0,0],"No sales":[0,0,0],"Zero withdrawals":[6,2,0],
    "All exchanged":[6,6,0],"All withdrawn":[6,0,6],"Historical":[6,6,0]
  };
  const [total,exchanged,withdrawn]=exampleCounts[state]??[6,2,1];
  const duration:Record<string,number>={
    "At target":exchangeTargetDays,"Just above":exchangeTargetDays+1,"Long exchange":165,
    "Exceptional duration":1280,"Zero days":0,"One day":1
  };
  const missing=state==="Missing outcomes";
  const exchangeSampleSize=state==="No duration"?0:state==="Partial dates"?1:exchanged;
  return {
    sales:{length:total},exchanged:missing?null:exchanged,withdrawn:missing||state==="Partial outcomes"?null:withdrawn,exchangeSampleSize,
    avgDaysToExchange:exchangeSampleSize?(duration[state]??65):null,
    conversionPct:total&&!missing?Math.round(exchanged/total*100):null,
    fallThroughPct:total&&!missing&&state!=="Partial outcomes"?Math.round(withdrawn/total*100):null
  };
}

function rowData(state:string){
  const d=salesPreview(state==="Large portfolio"?"Large portfolio":"Established");
  const samples=d.sales;
  const n=state==="No sales"?0:state==="One sale"?1:state==="Small share"?1201:state==="Large counts"?12500:samples.length;
  const only:Record<string,string>={"Active only":"active","Completed only":"completed","Withdrawn only":"withdrawn","On hold only":"on_hold","Exchanged only":"active"};
  d.sales=Array.from({length:n},(_,i)=>{
    const base=samples[i%samples.length];
    const status=only[state]??(state==="Historical"?(i%3?"completed":"withdrawn"):state==="Small share"?(i?"active":"on_hold"):base.status);
    const exchanged=status==="completed"||status==="active"&&(state==="Exchanged only"||(!only[state]&&state!=="Small share"&&base.exchanged));
    return {...base,status,exchanged,id:"example-"+i,
      photoUrl:state==="Missing photos"?null:state==="Failed photo"&&!i?"data:image/png;base64,AAAA":base.photoUrl,
      address:state==="Missing information"&&!i?"":state==="Long addresses"&&!i?"The Old Vicarage and Coach House, Lower Church Lane, Bourton-on-the-Water, Gloucestershire, GL54 2AB":base.address,
      addedAt:state==="No dates"||state==="Missing information"&&i===1?undefined:Date.UTC(2026,11,14-i)};
  });
  return d;
}

function RowExample({part,state,retry}:{part:string;state:string;retry:()=>void}){
  const [destination,show]=useState<{status:string}|{file:string}>();
  useEffect(()=>show(undefined),[state]);
  const d=rowData(state);
  const common={d,retry,loading:state==="Loading",refreshing:state==="Refreshing",restricted:state==="Restricted",unavailable:state==="Unavailable"};
  const inspect=(status:string)=>show({status});
  const preview=(file:string)=>show({file});
  return <div className="fa-root">
    {part==="band"?<StatusDistribution d={d} inspect={inspect}/>:
     part==="recentRow"?<RecentProperty sale={d.sales[0]} agencyId={d.agencyId} preview={preview}/>:
     part==="recent"?<RecentSales {...common} rows={state==="No eligible records"?[]:undefined} go={()=>inspect("")} preview={preview}/>:
     <SalesStatus {...common} inspect={inspect}/>}
    {destination&&<div className="fa-stack"><div className="fa-line"><span role="status">Preview · {d.name} · {"file" in destination?destination.file:destination.status||"All sales"}</span>
      <Button variant="secondary" size="sm" onClick={()=>show(undefined)}>Close preview</Button></div>
      {"status" in destination&&d.sales.length<=48&&<AgencySales d={d} actions={null} demo={state} selection={destination} importOpen={false}/>}
    </div>}
  </div>;
}
