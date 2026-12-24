"use client";

import { useState, useId, useRef, useEffect, type ReactNode } from "react";
import {
  MagnifyingGlass, WarningCircle, CalendarBlank, Tray, ClipboardText, ChatCircleDots, CaretDown, CaretLeft, CaretRight,
  Check, Prohibit, ArrowLeft, EnvelopeSimple, Clock,
  ArrowRight, HouseLine,
} from "@phosphor-icons/react";
import { PositiveEmpty, PositiveEmptyIcon } from "@/components/futureglass/states";
import { PropertyThumb } from "@/components/ui/PropertyThumb";

import type { WithdrawalReason } from "@prisma/client";
import { Button } from "@/components/arc/button/button";
import { DateField } from "@/components/ui/DateField";
import { Overflow } from "@/app/dev/components/align/hub/rows";
import { ResumeFileModal } from "@/components/transaction/ResumeFileModal";
import { WithdrawFileModal } from "@/components/transaction/WithdrawFileModal";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import "@/components/reminders/fg/reminders-fg.css";
import { FutureGlassSelect } from "@/components/ui/Select";
import "./hub-operational.css";
import "./operational-checks.css";

export type Queue = "searches" | "risk" | "mortgage" | "filing" | "reviews" | "quiet";
export type Availability = "ready" | "loading" | "unavailable";
export type Item = {
  id: string; title: string; secondary: string; reason: string; timing: string;
  exchange?: string; signal?: string; duration?: string; timingTone?: "warning" | "muted"; hold?: boolean; href?: string;
  photoUrl?: string | null; fileDetails?: string; note?: string; urgent?: boolean;
  conflict?: "confirmed" | "potential";
  transactionId?: string; signature?: string; reviewId?: string;
  filing?: { ids: string[]; candidates: { id: string; label: string }[]; preview: string };
};
export type QueueOperation =
  | { kind: "dismiss" | "done" }
  | { kind: "file"; candidate: string }
  | { kind: "defer"; value: string | number | null }
  | { kind: "resume"; keepPaused: boolean }
  | { kind: "withdraw"; reason: WithdrawalReason; note: string | null };
export type QueueResult = { ok: true; warning?: string } | { ok: false; error?: string; remainingIds?: string[] };
export type QueueData = { queue: Queue; title?: string; availability: Availability; rows: Item[]; initiallyOpen?: boolean };
export type QueueHandler = (queue: Queue, item: Item, operation: QueueOperation) => Promise<QueueResult>;
function todayInputDate() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function ReviewDatePanel({ item, back, save, pending, error }: {
  item: Item;
  back: () => void;
  save: (date: string) => void;
  pending: boolean;
  error?: string;
}) {
  const [date, setDate] = useState("");
  const min = todayInputDate();
  const heading = useId();
  return <form className="hop-date-panel" aria-labelledby={heading} aria-busy={pending}
    onSubmit={(event) => {
      event.preventDefault();
      if (date && date >= min && !pending) save(date);
    }}>
    <div className="hop-date-heading">
      <Button type="button" variant="ghost" size="sm" aria-label="Back to actions" data-panel-focus
        aria-disabled={pending} onClick={() => { if (!pending) back(); }}><ArrowLeft size={16} aria-hidden /></Button>
      <h4 id={heading}>{item.hold ? "Set a hold review date" : "Pick a new review date"}</h4>
    </div>
    <div className="hop-date-context">
      <p>{item.title}</p>
      {item.timing && <p className="hop-meta">{item.timing}</p>}
    </div>
    <DateField aria-label="New review date" className="agent-input" style={{ width: "100%" }}
      min={min} value={date} required readOnly={pending} onChange={(event) => setDate(event.target.value)} />
    {error && <p className="hop-row-error" role="alert">{error}</p>}
    <div className="hop-date-actions">
      <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={back}>Back</Button>
      <Button type="submit" size="sm" disabled={!date || date < min || pending}>{pending ? "Saving date…" : "Save date"}</Button>
    </div>
  </form>;
}
export const ORDER: Queue[] = ["risk", "mortgage", "filing", "reviews", "quiet"];
export const TITLES: Record<Queue, string> = {
  searches:"Overdue searches", risk: "Files at risk", mortgage: "Mortgage offers expiring", filing: "Needs filing",
  reviews: "Files to review", quiet: "Files gone quiet",
};
export function HubChecksPipelineLayout({ checks, pipeline, activity, wins, agenda, chains }: {
  checks: ReactNode; pipeline: ReactNode; activity?: ReactNode; wins?: ReactNode; agenda?: ReactNode; chains?: ReactNode;
}) {
  return <div className="hop-pipeline-composition">
    <div className="hop-pipeline-layout">
      <div className="hop-pipeline-slot">{checks}</div>
      {agenda && <div className="hop-agenda-slot">{agenda}</div>}
      {chains && <div className="hop-chain-slot">{chains}</div>}
      {pipeline && <div className="hop-pipeline-chart">{pipeline}</div>}
      {activity && <div className="hop-activity-slot">{activity}</div>}
      {wins && <div className="hop-wins-slot">{wins}</div>}
    </div>
  </div>;
}


function CheckRowsSkeleton() {
  return <div role="status" aria-label="Loading checks" aria-busy="true" className="oc-sk-rows">
    {[128, 106, 118].map((width, index) => (
      <article key={width} aria-hidden="true" data-open={index === 0}>
        <div className="oc-row">
          <span className="hw-sk oc-sk-photo" />
          <span className="hw-sk-addr">
            <span className="hw-sk hw-sk-l1" style={{ width }} />
            <span className="hw-sk hw-sk-town" />
          </span>
          <span className="hw-sk oc-status" />
          <span className="hw-sk oc-caret" />
        </div>
        {index === 0 && <div className="oc-detail">
          <span className="hw-sk hw-sk-why" />
          <div className="oc-actions"><span className="hw-sk" /><span className="hw-sk" /></div>
        </div>}
      </article>
    ))}
  </div>;
}

export function OperationalChecksSkeleton({ categories = ORDER.length }: { categories?: number }) {
  return <div className="hop-pipeline-checks oc-checks" data-checks-loading>
    <section className="oc-card fg-surface" aria-label="Operational checks">
      <header className="oc-head">
        <h2 className="hw-card-title">Operational checks</h2>
        <span aria-hidden="true" className="hw-sk hw-sk-town" />
      </header>
      <div className="oc-body">
        <div className="oc-nav" aria-hidden="true">
          {[96, 139, 82, 109, 118].slice(0, categories).map(width => (
            <div className="oc-sk-category" key={width}>
              <i className="hw-sk" /><i className="hw-sk" style={{ width }} /><i className="hw-sk" />
            </div>
          ))}
        </div>
        <div className="oc-mobile" aria-hidden="true"><div className="hw-sk oc-sk-picker" /></div>
        <div className="oc-list"><CheckRowsSkeleton /></div>
      </div>
    </section>
  </div>;
}

const PAGE_SIZE = 6;
const styles = {
  searches:{icon:MagnifyingGlass,tone:"amber"}, risk: {icon:WarningCircle,tone:"red"}, mortgage:{icon:CalendarBlank,tone:"amber"},
  filing:{icon:Tray,tone:"blue"}, reviews:{icon:ClipboardText,tone:"violet"}, quiet:{icon:ChatCircleDots,tone:"teal"},
};
type FileOption = {id:string;label:string};
type Props = {
  queues: QueueData[];
  files?: FileOption[];
  onAction: QueueHandler;
  onRetry: (queue: Queue) => void;
  reviewsHref?: string;
  simulateNavigation?: boolean;
};
function keyOf(queue:Queue, item:Item) { return queue+":"+item.id; }

export function HubOperationalSection({queues,files=[],onAction,onRetry,reviewsHref,simulateNavigation}:Props) {
  const feedback = useShellFeedback();
  const uid = useId();
  const [hidden,setHidden] = useState<string[]>([]);
  const [partial,setPartial] = useState<Record<string,string[]>>({});
  const [choice,setChoice] = useState<Record<string,string>>({});
  const [review,setReview] = useState(false);
  const [modal,setModal] = useState<{item:Item;action:"resume"|"withdraw"}>();
  const [page,setPage] = useState(0);
  const [paging,setPaging] = useState(false);
  const pending = useRef<(() => void) | null>(null);
  const [selected,select] = useState<string|null|undefined>(
    queues.length && queues.some(q=>q.rows.length && q.availability==="ready") && queues.every(q=>q.initiallyOpen===false) ? null : undefined);
  const [category,setCategory] = useState<Queue>();
  const groups = queues.map(q=>{
    const rows = (q.availability==="ready" ? q.rows : []).filter(item=>!hidden.includes(keyOf(q.queue,item))).map(item=>{
      const ids = partial[keyOf(q.queue,item)];
      return ids && item.filing ? {...item,filing:{...item.filing,ids:item.filing.ids.filter(id=>ids.includes(id))}} : item;
    }).filter(item=>!item.filing || item.filing.ids.length);
    const count = rows.reduce((n,r)=>n+(r.filing?.ids.length??1),0);
    const badge = q.availability==="loading"?"…":q.availability==="unavailable"?"!":count;
    return {...q,...styles[q.queue],name:q.title??TITLES[q.queue],rows,count,badge};
  });
  const remaining = groups.reduce((n,g)=>n+g.count,0);
  const [initial] = useState(remaining);
  const first = groups.find(g=>g.count) ?? groups.find(g=>g.availability!=="ready") ?? groups[0];
  const requested = groups.find(g=>g.queue===category);
  const active = requested?.availability==="ready" && !requested.count && !remaining ? first : requested ?? first;
  const focus = useRef<HTMLDivElement>(null);
  useEffect(()=>()=>{pending.current?.()},[]);
  if (!active) return null;
  if (groups.every(g=>g.availability==="loading")) return <OperationalChecksSkeleton categories={groups.length} />;
  const {queue,rows,icon:Active} = active;
  const selectedIndex = rows.findIndex(r=>r.id===selected);
  const pageIndex = selectedIndex >= 0 ? Math.floor(selectedIndex / PAGE_SIZE)
    : Math.min(page, Math.floor(Math.max(0,rows.length-1) / PAGE_SIZE));
  const start = pageIndex * PAGE_SIZE;
  const visibleRows = rows.slice(start,start+PAGE_SIZE);
  const current = selected===null ? null : selectedIndex>=0 ? selected : visibleRows[0]?.id;
  function changePage(index:number) {
    const row = rows[index * PAGE_SIZE];
    if (!row) return;
    setPaging(true);
    setPage(index);
    select(row.id);
    setReview(false);
  }
  const complete = !remaining && groups.every(g=>g.availability==="ready");

  function go(q:Queue, id?:string) {
    setPaging(false);
    setCategory(q); select(id); setReview(false); setPage(0);
  }
  function resolve(item:Item, operation:QueueOperation, title:string) {
    // The newest decision gets Undo. Commit its predecessor before replacing the pill.
    setPaging(false);
    pending.current?.();
    const key = keyOf(queue,item);
    setModal(undefined);
    setHidden(prev=>[...prev,key]);
    const index = rows.indexOf(item);
    const next = rows[index+1] ?? rows[index-1];
    if (next) { setCategory(queue); select(next.id); setReview(false); }
    else go(groups.find(g=>g.queue!==queue && g.count)?.queue ??
      groups.find(g=>g.availability!=="ready")?.queue ?? queue);
    function refocus(){
      requestAnimationFrame(()=> (focus.current?.querySelector<HTMLElement>('.oc-row[aria-expanded=true]') ?? focus.current)?.focus({preventScroll:true}));
    }
    refocus();
    const restore = () => {
      setHidden(prev=>prev.filter(k=>k!==key));
      go(queue,item.id);
      setPage(Math.floor(index/PAGE_SIZE));
      refocus();
    };
    // Keep the real write cancellable, including operations without a safe inverse.
    const guard = (event:BeforeUnloadEvent) => {event.preventDefault();event.returnValue=true};
    if (!simulateNavigation) window.addEventListener("beforeunload",guard);
    let settled = false;
    function finish(){
      if (settled) return false;
      settled=true;
      pending.current=null;
      pill.remove();
      return true;
    }
    async function commit(){
      if (!finish()) return;
      try {
        const result = await onAction(queue,item,operation);
        if (!result.ok) {
          if (result.remainingIds?.length) setPartial(prev=>({...prev,[key]:result.remainingIds!}));
          restore();
          feedback.error(result.error || "Couldn’t save. Try again.");
        } else if (result.warning) feedback.error(result.warning);
      } catch {
        restore();
        feedback.error("Couldn’t save. Try again.");
      } finally {
        window.removeEventListener("beforeunload",guard);
      }
    }
    pending.current=commit;
    const pill = feedback.publish({kind:"success",title,onUndoTimeout:commit,actions:[{label:"Undo",run:()=>{
      if (!finish()) return;
      window.removeEventListener("beforeunload",guard);
      restore();
    }}]});
    if (!pill.id) void commit();
  }
  function reviewMenu(item:Item): Parameters<typeof Overflow>[0]["items"] {
    return [
      {key:"date",icon:<CalendarBlank size={15}/>,title:"Pick a new date",renderPanel:({back,close})=>
        <ReviewDatePanel item={item} pending={false} back={back} save={date=>{
          close(); resolve(item,{kind:"defer",value:date},"Review rescheduled");
        }}/>},
      ...(item.hold ? [
        {key:"fortnight",icon:<Clock size={15}/>,title:"Wait two more weeks",onClick:()=>resolve(item,{kind:"defer",value:14},"Hold extended")},
        {key:"indefinite",icon:<Clock size={15}/>,title:"Hold indefinitely",onClick:()=>resolve(item,{kind:"defer",value:null},"Hold extended")},
        {key:"withdraw",icon:<Prohibit size={15}/>,title:"Withdraw the file",danger:true,onClick:()=>setModal({item,action:"withdraw"})},
      ]:[]),
    ];
  }
  const empty = active.availability==="unavailable" ? <><WarningCircle size={26}/>Couldn’t load {active.name.toLowerCase()}
      <button className="oc-action" onClick={()=>onRetry(queue)}>Try again</button></> :
    <><PositiveEmptyIcon/>Nothing left here
      <button className="oc-action" onClick={()=>go(first.queue)}>Next check <ArrowRight/></button></>;
  return <div className="hop-pipeline-checks oc-checks" tabIndex={-1} ref={focus}>
    <section className="oc-card fg-surface" aria-label="Operational checks">
      <header className="oc-head">
        <h2 className="hw-card-title">Operational checks</h2>
        {remaining > 0 && <div className="oc-total" aria-live="polite">
          <svg width="18" height="18" viewBox="0 0 20 20" fill="none" strokeWidth="2.5" aria-hidden>
            <circle cx="10" cy="10" r="8" stroke="currentColor" opacity=".16"/>
            <circle cx="10" cy="10" r="8" pathLength="1" stroke="var(--agent-success)" strokeDasharray="1" strokeDashoffset={remaining/Math.max(initial,remaining,1)} transform="rotate(-90 10 10)"/>
          </svg>
          {remaining} remaining
        </div>}
      </header>
      {complete ? <PositiveEmpty heading="You’re all caught up" text="No outstanding checks across your files." /> :
        groups.every(g=>g.availability==="unavailable") ? <div className="oc-empty" role="status">{empty}</div> :
        <div className="oc-body">
          <div className="oc-nav" role="group" aria-label="Check categories">
            {groups.map(({name,icon:Icon,tone,queue:q,badge})=><button key={q} data-tone={tone} aria-pressed={q===queue} onClick={()=>go(q)}>
              <Icon size={18} weight={q===queue?"duotone":"regular"}/>{name}
              {badge ? <span>{badge}</span> : <Check size={15} aria-label="Cleared" color="var(--agent-success)"/>}
            </button>)}
          </div>
          <div className="oc-mobile" data-tone={active.tone}>
            <FutureGlassSelect subtle label="Check category" value={queue} onChange={value=>go(value as Queue)}
              height={42} radius={12} density="compact"
              triggerContent={<><Active size={19}/><strong>{active.name}</strong><span>{active.badge}</span></>}
              options={groups.map(g=>({value:g.queue,label:g.name+" · "+(g.badge||"Clear")}))}/>
          </div>
          <div className="oc-list" key={queue} aria-label={active.name} role="group">
            {active.availability==="loading" ? <CheckRowsSkeleton /> : !rows.length && <div className="oc-empty" role="status">{empty}</div>}
            {visibleRows.map((item,index)=>{
              const key = keyOf(queue,item), open = current===item.id;
              const {filing} = item;
              const candidates = filing?.candidates ?? [];
              const options = open && filing ? [...candidates,...files.filter(f=>!candidates.some(c=>c.id===f.id))] : [];
              const target = options.find(o=>o.id===(choice[key] ?? (candidates.length===1 ? candidates[0].id : undefined)));
              const count = filing?.ids.length ?? 1;
              const status = item.duration || item.timing;
              const detail = item.signal || item.reason || item.timing;
              const note = item.note ?? [item.signal && item.reason, item.duration && item.timing!==detail && item.timing, item.exchange,
                item.conflict==="confirmed" ? "Offer expires before exchange" : item.conflict==="potential" ? "Offer may expire before exchange" : null].filter(Boolean).join(" · ");
              return <article key={key} data-open={open} className={paging ? "hw-reveal" : undefined}
                style={paging ? {animationDelay: index * 38 + "ms"} : undefined}>
                <button className="oc-row" aria-expanded={open} aria-controls={uid+key} onClick={()=>{setPage(pageIndex);select(open?null:item.id);setReview(false)}}>
                  {filing ? <span className="oc-mail"><EnvelopeSimple size={19}/></span> : <PropertyThumb size={36} photoUrl={item.photoUrl??null}/>}
                  <span className="oc-label"><strong>{item.title}</strong><small>{item.secondary}</small></span>
                  <span className="oc-status" data-tone={item.urgent || item.conflict==="confirmed"?"red":queue==="risk"||queue==="mortgage"||item.timingTone==="warning"?"amber":"neutral"}>{status}</span>
                  <CaretDown size={14} className="oc-caret"/>
                </button>
                <div className="oc-reveal" id={uid+key} inert={!open}><div>
                  <div className="oc-detail">
                    {filing ? <><p>{filing.preview}</p>
                      <FutureGlassSelect subtle density="compact" className="oc-picker" height={36} radius={9}
                        label={candidates.length===1?"Suggested file":candidates.length?"Choose a file":"No suggested file"}
                        placeholder="Choose a property" options={options.map(o=>({value:o.id,label:o.label}))}
                        value={target?.id??null} onChange={value=>setChoice(prev=>({...prev,[key]:value}))}/>
                      {open && !options.length && <p>No available files to choose from.</p>}
                    </> : <><strong>{detail}</strong>{note && <p>{note}</p>}</>}
                    {review && open && <div className="oc-file"><HouseLine size={17}/><span><strong>{item.title}</strong><br/>
                      {item.secondary}{item.fileDetails && <><br/>{item.fileDetails}</>}{item.href && <><br/><a href={item.href}>Open property file →</a></>}</span></div>}
                    <div className="oc-actions">
                      {filing ? <button disabled={!target} className="oc-action" onClick={()=>target && resolve(item,{kind:"file",candidate:target.id},"Filed against "+target.label)}>
                        <Tray/>{count>1?"File "+count+" emails":"File email"}</button> :
                        queue==="reviews" ? <button className="oc-action" onClick={()=>item.hold ? setModal({item,action:"resume"}) : resolve(item,{kind:"done"},"Review complete")}>
                          <Check/>{item.hold?"Take off hold":"Mark done"}</button> :
                        <button className="oc-action" aria-expanded={review && open} onClick={()=>setReview(!review)}><HouseLine/>{review && open?"Hide file details":"View file details"}</button>}
                      {queue==="searches"?item.href&&<a href={item.href}>Open file <ArrowRight/></a>:<button className="oc-secondary" onClick={()=>queue==="reviews" ? resolve(item,{kind:"defer",value:7},"Review moved on a week") :
                        resolve(item,{kind:"dismiss"},filing ? count>1?"Emails dismissed":"Email dismissed":"Alert hidden for two weeks")}>
                        {!filing && <Clock/>}{queue==="reviews"?"Wait a week":filing?count>1?"Dismiss "+count+" emails":"Dismiss":"Hide for 2 weeks"}
                      </button>}
                      {queue==="reviews" && <><Overflow items={reviewMenu(item)} label={"More actions: "+item.title}/>
                        {item.href && <a href={item.href}>Open file</a>}</>}
                    </div>
                  </div>
                </div></div>
              </article>;
            })}
            {rows.length>PAGE_SIZE && <nav className="oc-pager" aria-label={active.name+" pages"}>
              <button type="button" className="hw-icbtn hw-action-circle" aria-label="Previous page"
                disabled={pageIndex===0} onClick={()=>changePage(pageIndex-1)}>
                <CaretLeft size={15} weight="bold" aria-hidden/>
              </button>
              <span aria-live="polite" aria-atomic="true">Showing {start+1}{visibleRows.length>1 && "–"+(start+visibleRows.length)} of {rows.length}</span>
              <button type="button" className="hw-icbtn hw-action-circle" aria-label="Next page"
                disabled={start+PAGE_SIZE>=rows.length} onClick={()=>changePage(pageIndex+1)}>
                <CaretRight size={15} weight="bold" aria-hidden/>
              </button>
            </nav>}
            {queue==="reviews" && reviewsHref && <a className="oc-more" href={reviewsHref}>All reviews on To-Do <ArrowRight/></a>}
          </div>
        </div>}
    </section>
    {modal?.action==="resume" && <ResumeFileModal glass address={modal.item.title} onCancel={()=>setModal(undefined)}
      onResume={keepPaused=>resolve(modal.item,{kind:"resume",keepPaused},"File taken off hold")}/>}
    {modal?.action==="withdraw" && <WithdrawFileModal glass onCancel={()=>setModal(undefined)}
      onConfirm={(reason,note)=>resolve(modal.item,{kind:"withdraw",reason,note},"File withdrawn")}/>}
  </div>;
}
