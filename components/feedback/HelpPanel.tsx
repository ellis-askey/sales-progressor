"use client";
import {WelcomeReplay} from "@/components/welcome/WelcomeProvider";
import { useContext, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowLeft, ArrowRight, BookOpen, Lifebuoy, Bug, ChatCircle, Lightbulb, CaretRight, Cookie } from "@phosphor-icons/react";
import { CookieSettings } from "@/components/analytics/CookieSettings";
import { getConsent } from "@/lib/analytics/consent";
import { SearchField } from "@/components/ui/SearchField";
import { Button } from "@/components/ui/Button";
import { broadTopic,handoffKey } from "@/lib/help/topics";
import { beginSupport,helpSignal, loadHelp } from "@/app/agent/help/actions";
import { searchHelp, type Article } from "@/lib/help/reader";
import { ReportForm } from "./ReportForm";
import styles from "./HelpPanel.module.css";

export function HelpPanel({sample,close,full=false}:{sample?:Article[];close?:()=>void;full?:boolean}){
  const path=usePathname();
  const cookies=useContext(CookieSettings);
  const [items,setItems]=useState<Article[]|null>(sample??null);
  const [attempt,retry]=useState(0);
  const [error,setError]=useState(false);
  const [query,search]=useState("");
  const [expanded,expand]=useState(false);
  const [area,setArea]=useState("");
  const [article,select]=useState<Article>();
  const [form,report]=useState<"bug"|"suggestion">();
  const [vote,setVote]=useState("");
  const [limit,setLimit]=useState(5);
  const [preview,setPreview]=useState("");
  const heading=useRef<HTMLHeadingElement>(null);
  const lastButton=useRef<HTMLButtonElement|null>(null);
  const missed=useRef(false);
  useEffect(()=>{
    if(sample)return;
    let active=true;
    setError(false);setItems(null);select(undefined);
    loadHelp(path).then(a=>{if(active){setItems(a??[]);setError(!a)}}).catch(()=>{if(active)setError(true)});
    return ()=>{active=false};
  },[path,attempt,sample]);
  useEffect(()=>{if(form||article)heading.current?.focus()},[article,form]);
  const matches=searchHelp((items??[]).filter(a=>!area||a.area===area),query)
    .sort((a,b)=>query.trim()?0:(b.priority??Number(b.relevant))-(a.priority??Number(a.relevant))||a.title.localeCompare(b.title,"en-GB"));
  const contextual=!query.trim()&&!area&&matches.some(item=>item.relevant);
  const topics=Array.from(new Set(items?.map(a=>a.area)));
  const pinned=[...matches.filter(a=>a.relevant).map(a=>a.area),"Sales & files","Reminders","Client care","Completions","Auto emails","Property files"];
  const rank=(topic:string)=>pinned.includes(topic)?pinned.indexOf(topic):999;
  topics.sort((a,b)=>rank(a)-rank(b)||a.localeCompare(b,"en-GB"));
  const noResults=!!items?.length&&matches.length===0;
  useEffect(()=>{
    if(sample||!noResults||query.trim().length<3||missed.current||!getConsent().analytics)return;
    const timer=setTimeout(()=>{missed.current=true;void helpSignal("miss","topic:"+(area||broadTopic(query)),0).catch(()=>{})},1300);
    return ()=>clearTimeout(timer);
  },[query,area,noResults,sample]);
  function signal(type:string,item?:Article){
    if(!sample&&item&&getConsent().analytics)void helpSignal(type,item.id,item.version).catch(()=>{});
  }
  function go(url:string){
    if(sample){setPreview("Preview only. No changes were made.");return}
    close?.();window.location.assign(url);
  }
  function back(){
    if(form)report(undefined);else select(undefined);
    setPreview("");
    requestAnimationFrame(()=>lastButton.current?.isConnected?lastButton.current.focus():heading.current?.focus());
  }
  async function rate(value:string){
    if(!article||vote==="saving")return;
    setVote("saving");
    try{setVote(sample||await helpSignal(value,article.id,article.version)?"saved":"failed")}
    catch{setVote("failed")}
  }
  const [opening,setOpening]=useState(false);
  async function contact(){
    if(sample){go("/agent/support");return}
    if(opening)return;
    setOpening(true);
    try{
      sessionStorage.removeItem(handoffKey);
      if(getConsent().analytics){
        signal("support",article);
        const token=await Promise.race([beginSupport(article?.id??"",article?.version??0),new Promise<null>(resolve=>setTimeout(()=>resolve(null),1200))]);
        if(token)sessionStorage.setItem(handoffKey,token);
      }
    }catch{ /* Privacy mode and reporting failures must never block support. */ }
    go("/agent/support");
  }
  const controls=<div className={styles.list}>
    <button disabled={opening} onClick={contact}><ChatCircle/>Message us<CaretRight/></button>
    <button onClick={e=>{lastButton.current=e.currentTarget;report("bug")}}><Bug/>Report an issue<CaretRight/></button>
    <button onClick={e=>{lastButton.current=e.currentTarget;report("suggestion")}}><Lightbulb/>Suggest an improvement<CaretRight/></button>
  </div>;
  function results(list:Article[]){
    return list.length?<div className={styles.list}>{list.map(a=><button key={a.id} onClick={e=>{
      lastButton.current=e.currentTarget;setVote("");select(a);signal("view",a)
    }}><span className={styles.result}><strong>{a.title}</strong>{!area&&<small>{a.area}</small>}</span><CaretRight/></button>)}</div>:null;
  }
  return <div className={styles.root} data-help-panel="">
    {form||article?<Button variant="ghost" size="sm" onClick={back}><ArrowLeft/>Back</Button>:null}
    <div className={styles.enter} key={form??article?.id??"home"}>
      {form?<><h3 ref={heading} tabIndex={-1}>{form==="bug"?"Report an issue":"Suggest an improvement"}</h3>
        <ReportForm category={form} sample={!!sample} back={back}/></>:article?<article>
        <header className={styles.article}><small><BookOpen size={16}/> {article.area}</small><h3 ref={heading} tabIndex={-1}>{article.title}</h3></header>
        <p>{article.answer}</p>
        <ol>{article.steps.map((step,i)=><li key={i}>{step}</li>)}</ol>
        <aside><b><Lifebuoy size={18}/> If you’re stuck</b><p>{article.retry}</p></aside>
        {article.href&&<Button variant="primary" onClick={()=>go(article.href!)}>Open {article.area}<ArrowRight/></Button>}
        <div className={styles.row} aria-live="polite">{vote==="saved"?"Thanks for letting us know.":<>
          {vote==="failed"?"Couldn’t save. Try again.":"Did this help?"}
          <Button disabled={vote==="saving"} size="sm" variant="secondary" onClick={()=>rate("helpful")}>Yes</Button>
          <Button disabled={vote==="saving"} size="sm" variant="secondary" onClick={()=>rate("unhelpful")}>No</Button></>}</div>
        {controls}
      </article>:<>
        {items?.length?<><SearchField value={query} onChange={q=>{if(!q)missed.current=false;search(q);setLimit(5)}} ariaLabel="Search help" placeholder="What do you need help with?" futureGlass/>
          {full&&!query&&!area?<><div className={styles.topics}>{topics.slice(0,expanded?undefined:6).map(t=><button key={t} onClick={()=>{setArea(t);setLimit(5)}}>{t}<CaretRight size={15}/></button>)}</div>
          {topics.length>6&&<Button size="sm" variant="ghost" aria-expanded={expanded} onClick={()=>expand(!expanded)}>{expanded?"Fewer topics":"All "+topics.length+" topics"}</Button>}</>:
          <div className={styles.row}><label>Topic <select value={area} onChange={e=>{setArea(e.target.value);setLimit(5)}}>
          <option value="">All topics</option>{topics.map(t=><option key={t}>{t}</option>)}</select></label></div>}
          <h3 ref={heading} tabIndex={-1}>{query?matches.length+(matches.length===1?" result":" results"):area|| (contextual?"Help for this page":"Browse guides")}</h3>
          {noResults?<p role="status">No matching guides. Try a shorter phrase or message us below.</p>:null}
          {results(matches.slice(0,limit).filter(a=>!contextual||a.relevant))}
          {contextual&&matches.slice(0,limit).some(a=>!a.relevant)&&<><h3>More guides</h3>{results(matches.slice(0,limit).filter(a=>!a.relevant))}</>}
          {matches.length>limit&&<Button variant="ghost" size="sm" onClick={()=>setLimit(limit+10)}>Show more guides</Button>}
          {!full&&<Button variant="ghost" onClick={()=>go("/agent/help")}>Open Help Centre<ArrowRight/></Button>}
          <hr/></>:error?<div role="alert">We couldn’t load guides. <Button size="sm" variant="ghost" onClick={()=>retry(attempt+1)}>Try again</Button></div>
          :!items?<div role="status" aria-label="Loading guides" className={styles.loading}><i/><i/><i/></div>:null}
        {!sample&&<WelcomeReplay/>}
        <h3>How can we help?</h3>{controls}
        {(cookies||sample)&&<Button variant="ghost" size="sm" onClick={()=>{if(sample)setPreview("Cookie preferences preview");else{close?.();cookies?.open()}}}><Cookie/>Cookie settings</Button>}
      </>}
      {preview&&<p role="status">{preview}</p>}
    </div>
  </div>
}
