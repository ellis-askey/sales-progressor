"use client";
import { useMemo,useState,type ReactNode } from "react";
import Link from "next/link";
import {motion,useReducedMotion} from "motion/react";
import {Buildings,CaretDown,CaretRight} from "@phosphor-icons/react";
import {Button} from "@/components/arc/button/button";
import {motionTokens} from "@/components/arc/lib/motion-tokens";
import {NeutralCardEmpty,PositiveEmpty} from "@/app/dev/components/align/hub/states";
import {GlassTabs} from "@/app/dev/futureglass/liquid-glass/glass-tabs";
import {Popover,PopoverMenuItem} from "@/components/ui/Popover";
import {ContactAvatar} from "@/components/ui/Avatar";
import {ContactInfoPopover} from "@/components/ui/ContactInfoPopover";
import {SearchField} from "@/components/ui/SearchField";
import {SortableHeading} from "@/components/ui/SortableHeading";
import {Skeleton} from "@/components/ui/Skeleton";
import {AnimatedNumber} from "@/components/ui/AnimatedNumber";
import {FilesIdentity} from "@/components/transactions/FilesIdentity";
import {useShellFeedback} from "@/components/layout/futureglass/shell-feedback";
import {withFrom} from "@/lib/agent/back-nav";
import {calculateClientFee} from "@/lib/progression/client-fees";
import {salePill} from "@/lib/progression/sale-pill";
import type {ClientAgencyDetail as Detail} from "@/lib/services/progression-clients";
import type {InvoiceState} from "@/app/actions/agency-sales-invoice";
import {AgencyInvoice,InvoiceSkeleton} from "./AgencyInvoice";
import "./agency-sales.css";

const currency=new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP",maximumFractionDigits:2,minimumFractionDigits:0});
const money=(n:number)=>currency.format(n/100);
const collator=new Intl.Collator("en-GB",{numeric:true,sensitivity:"base"});
const columns=["Property","Agent","Agreed price","Progression fee","Status"] as const;
type Column=typeof columns[number];
const groups=["All","In progress","History"] as const;
type Group=typeof groups[number];

export function SalesLoading(){
  return <section className="fa-panel fg-surface as-sales" aria-label="Loading sales" role="status">
    <div className="fa-line"><Skeleton width={130}/><Skeleton variant="block" width={180} height={38}/></div>
    <InvoiceSkeleton/>
    <div className="fa-line"><Skeleton variant="block" width="45%" height={40}/><Skeleton variant="block" width="36%" height={40}/></div>
    {[1,2,3,4].map(i=><div key={i} className="as-placeholder"><div className="fa-actions"><Skeleton variant="block" width={46} height={46}/><Skeleton width={105}/></div><Skeleton width={90}/><Skeleton width={70}/><Skeleton width={80}/><Skeleton width={65}/></div>)}
  </section>
}

type Props={d:Detail;demo?:string;actions:ReactNode;example?:InvoiceState;restricted?:boolean;importOpen:boolean};
export function AgencySales({d,demo,actions,example,restricted=false,importOpen}:Props){
  const [q,search]=useState("");
  const [group,select]=useState<Group>("All");
  const [status,filter]=useState("");
  const [sort,order]=useState<{key:Column;asc:boolean}>();
  const reduced=useReducedMotion();
  const feedback=useShellFeedback();
  const showFee=!restricted&&!!d.feeModel;
  const data=useMemo(()=>{
    const people=new Map(d.people.map(p=>[p.id,p]));
    return d.sales.map(s=>{
      const agent=s.agentId?people.get(s.agentId):undefined;
      const pill=salePill(s.status,s.exchanged);
      const historic=s.status==="completed"||s.status==="withdrawn";
      const feeType=s.exchanged?"Earned":s.status==="active"?"Expected":null;
      const fee=showFee&&feeType?calculateClientFee(d.feeModel,s.pricePence??null,s.tenure):null;
      const values={Property:s.address||null,Agent:agent?.name??null,Status:pill.label,"Agreed price":s.pricePence??null,"Progression fee":fee};
      return {s,pill,agent,historic,fee,feeType,values};
    });
  },[d.sales,d.people,d.feeModel,showFee]);
  const current=data.filter(r=>!r.historic).length;
  const counts={All:data.length,"In progress":current,History:data.length-current};
  const visible=columns.filter(c=>c!=="Progression fee"||showFee);
  const subset=data.filter(r=>group==="All"||r.historic===(group==="History"));
  const statuses=Array.from(new Set(subset.map(r=>r.pill.label)));
  const term=q.trim().toLowerCase();
  const rows=subset.filter(({s,pill,agent})=>(!status||status===pill.label)&&
    [s.address,agent?.name].some(v=>(v??"").toLowerCase().includes(term)));
  if(sort&&visible.includes(sort.key))rows.sort((a,b)=>{
    const x=a.values[sort.key],y=b.values[sort.key];
    if(x==null||y==null)return Number(x==null)-Number(y==null);
    return (sort.asc?1:-1)*(typeof x==="number"&&typeof y==="number"?x-y:collator.compare(String(x),String(y)));
  });
  const toggle=(key:Column)=>order(prev=>({key,asc:prev?.key!==key||!prev.asc}));
  if(!data.length)return <section className="fa-panel fg-surface as-first">
    <h2>Property files</h2>
    <div className="fa-first">
      {d.removed?<NeutralCardEmpty icon={<Buildings size={20}/>} heading="No sales yet" text="Reinstate the agency to add sales."/>:
        !d.feeModel?<NeutralCardEmpty icon={<Buildings size={20}/>} heading="Set your progression fee" text="Configure your pricing before adding your first sale."/>:
        <PositiveEmpty heading="Ready for the first sale" text={importOpen?"Add a new sale or bring in one already underway.":"Add a new sale for this agency."}/>}
      {actions}
    </div>
  </section>;
  return <section className="fa-panel fg-surface as-sales">
    <div className="fa-line"><h2>Property files</h2>{actions}</div>
    {showFee&&!d.removed&&<AgencyInvoice key={d.agencyId} d={d} demo={demo} example={example}/>}
    <div className="as-tools">
      <span className="as-count" role="status" aria-live="polite">{rows.length} matching properties</span>
      <GlassTabs futureGlass size="sm" className="as-tabs" aria-label="Sales collection" value={group}
        options={groups.map(value=>({value,label:<>{value} <AnimatedNumber value={counts[value]}/></>}))}
        onValueChange={v=>{select(v);filter("")}}/>
      <SearchField value={q} onChange={search} ariaLabel="Search agency sales" placeholder="Search property or agent" futureGlass/>
      <div className="fa-actions">
        <Popover placement="bottom-end" menuArrowNavigation restoreTriggerFocus trigger={open=><button aria-expanded={open} className="hw-quiet"> {status||"Status"} <CaretDown size={14}/></button>}>
          {close=><>{["",...statuses].map(v=><PopoverMenuItem key={v} checked={status===v} onClick={()=>{filter(v);close()}}>{v||"All statuses"}</PopoverMenuItem>)}</>}
        </Popover>
        <div className="as-sort"><Popover placement="bottom-end" menuArrowNavigation restoreTriggerFocus trigger={open=><button aria-expanded={open} className="hw-quiet">Sort <CaretDown size={14}/></button>}>
          {close=><>{visible.map(v=><PopoverMenuItem key={v} checked={sort?.key===v} description={sort?.key===v?(sort.asc?"Ascending":"Descending"):undefined} onClick={()=>{toggle(v);close()}}>{v}</PopoverMenuItem>)}</>}
        </Popover></div>
      </div>
    </div>
    {!rows.length?<div className="fa-first" role="status">
      <NeutralCardEmpty icon={<Buildings size={20}/>} heading={term?"No matching properties":status?"No sales with this status":group==="History"?"No historical sales":"No sales in progress"}
        text={term||status?"Try a different search or clear the filters.":group==="History"?"Completed and withdrawn sales will appear here.":"All recorded sales are in History."}/>
      <Button variant="secondary" onClick={()=>{search("");filter("");if(!subset.length)select("All")}}>{term||status?"Clear filters":"View all sales"}</Button>
    </div>:<div className="fg-files-table files-switch-920 as-table" data-fee={showFee}>
      <div className="files-row-grid">{visible.map(key=><SortableHeading key={key} label={key} direction={sort?.key===key?sort.asc?"asc":"desc":undefined} onSort={()=>toggle(key)}/>)}</div>
      {rows.map(({s,agent,pill,fee,feeType})=>{
        const [line,...rest]=s.address.split(",").map(v=>v.trim());
        const identity=<FilesIdentity compact line={line||"Address unavailable"} location={rest.join(", ")} photoUrl={s.photoUrl}/>;
        return <motion.div key={s.id} layout={reduced?false:"position"} initial={reduced?false:{opacity:0,y:6}} animate={{opacity:1,y:0}}
          transition={{duration:motionTokens.duration.standard,ease:motionTokens.ease.standard}} className="fg-files-row">
          <div className="fg-files-row-inner files-row-grid">
            {demo?<button className="fg-files-property-link" onClick={()=>feedback.notify("Example property",line)}>{identity}</button>:
              <Link className="fg-files-property-link" href={withFrom("/agent/transactions/"+s.id,"/agent/clients/"+d.agencyId+"?tab=sales")}>{identity}</Link>}
            <div className="as-support fg-surface-inset" aria-hidden/>
            <div className="fg-files-cell as-agent">{agent?
              <ContactInfoPopover identityRole="agent" name={agent.name} label={agent.name} email={agent.email} image={agent.image}>
                <ContactAvatar identityRole="agent" contact={{name:agent.name}} image={agent.image} size={32}/>
                <span>{agent.name}</span>
              </ContactInfoPopover>:<small>Agent unavailable</small>}</div>
            <div className="fg-files-cell as-money as-price">{s.pricePence==null?<small>Price not recorded</small>:money(s.pricePence)}</div>
            {showFee&&<div className="fg-files-cell as-money as-fee">
              {fee==null?<small>{feeType?"Price needed":"—"}</small>:<>{money(fee)}<small>{feeType}</small></>}</div>}
            <div className="fg-files-cell fa-state" data-status={pill.cls}>{pill.label}</div>
            <CaretRight className="as-open" size={16} aria-hidden/>
          </div>
        </motion.div>
      })}
    </div>}
  </section>
}
