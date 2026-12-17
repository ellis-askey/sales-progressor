"use client";
import { useClientReducedMotion } from "./useClientMotion";
import { useState, useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { GlassTabs } from "@/components/futureglass/liquid-glass/glass-tabs";
import { Skeleton } from "@/components/ui/Skeleton";
import { Button } from "@/components/arc/button/button";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import { motion } from "motion/react";
import { Popover } from "@/components/ui/Popover";
import { Info } from "@phosphor-icons/react";

export function Choices<T extends string>({label,value,options,change}:{label:string;value:T;options:readonly T[];change:(v:T)=>void}){
 return <GlassTabs futureGlass size="sm" className="fa-filters bs-tabs" aria-label={label} value={value} options={options.map(value=>({value,label:value}))} onValueChange={change}/>;
}
export function Help({title,children}:{title:string;children:ReactNode}){
 return <Popover preset="popover" placement="top-end" width={300} focusFirstOnKeyboardOpen trigger={open=><button type="button" className="agent-icon-btn agent-icon-btn-md" aria-expanded={open} aria-label={title}><Info size={17}/></button>}>
  {()=> <div className="bs-help"><strong>{title}</strong>{children}</div>}
 </Popover>
}
export function Reveal({children}:{children:ReactNode}){
 const reduced=useClientReducedMotion();
 return <motion.div className="bs-stack" initial={reduced?false:{opacity:0,y:3}} animate={{opacity:1,y:0}} transition={{duration:motionTokens.duration.standard,ease:motionTokens.ease.standard}}>{children}</motion.div>
}
export function Resize({children}:{children:ReactNode}){
 const outer=useRef<HTMLDivElement>(null),inner=useRef<HTMLDivElement>(null);
 const reduced=useClientReducedMotion();
 useLayoutEffect(()=>{
   const el=outer.current,content=inner.current;
   if(!el||!content||reduced)return;
   let previous=content.offsetHeight,active:Animation|undefined;
   const resize=new ResizeObserver(()=>{
     const height=content.offsetHeight;
     if(!height||previous===height)return;
     const from=active?.playState==="running"?el.getBoundingClientRect().height:previous;
     previous=height;active?.cancel();
     if(!from)return;
     active=el.animate([{height:from+"px",overflow:"clip"},{height:height+"px",overflow:"clip"}],{duration:motionTokens.duration.standard*1000,easing:"cubic-bezier("+motionTokens.ease.standard.join(",")+")"});
   });
   resize.observe(content);
   return ()=>{resize.disconnect();active?.cancel()};
 },[reduced]);
 return <div ref={outer}><div ref={inner}>{children}</div></div>
}
export function EmailSkeleton(){
 return <div className="bs-stack bs-paper" role="status" aria-label="Preparing email">
  <Skeleton width={52} height={44} variant="block"/><Skeleton width="68%" height={24}/>
  {[95,88,70,92,65].map(w=><Skeleton key={w} width={w+"%"} height={13}/>)}<Skeleton width="46%" height={36} variant="block"/>
 </div>
}
export function BrandSkeleton({view}:{view:string}){
 return <div className="bs-grid" role="status" aria-label={"Preparing "+view}>
  <div className="bs-stack"><Skeleton width="45%" height={22}/><Skeleton width="86%"/>
   {view==="Identity"?<div className="bs-gallery">{Array.from({length:6},(_,i)=><Skeleton key={i} variant="block" height={145}/>)}</div>:
    <><Skeleton variant="block" height={40}/><Skeleton variant="block" height={view==="Replies"?92:42}/><Skeleton width={148} variant="block" height={36}/></>}
  </div>
  {view==="Identity"||view==="Sign-off"?<div className="bs-inset fg-surface-inset"><EmailSkeleton/></div>:
    <div className="bs-inset fg-surface-inset">{[1,2,3].map(i=><div key={i} className="fa-actions"><Skeleton width={40} height={40} variant="block"/><Skeleton width="68%" height={16}/></div>)}</div>}
 </div>
}
export function Unavailable({retry,restricted=false}:{retry:()=>void;restricted?:boolean}){
 return <div className="bs-stack" role="alert"><strong>{restricted?"These settings are restricted":"Couldn’t load these settings"}</strong>
 <p>{restricted?"Only the linked business owner can manage this connection.":"Your existing settings haven’t changed."}</p><div><Button variant="secondary" onClick={retry}>Try again</Button></div></div>
}
export function MailFrame({html,edit,thumbnail=false}:{html:string;edit?:(region:"type"|"header"|"button"|"finish")=>void;thumbnail?:boolean}){
 const ref=useRef<HTMLIFrameElement>(null);
 const [ready,show]=useState(false);
 const jump=useRef(edit);jump.current=edit;
 const reduced=useClientReducedMotion();
 useLayoutEffect(()=>{
   const frame=ref.current,doc=frame?.contentDocument;
   if(!frame||!doc)return;
   const parsed=new DOMParser().parseFromString(html,"text/html");
   parsed.querySelectorAll("script,iframe,object,embed,form,link,base,meta").forEach(n=>n.remove());
   parsed.querySelectorAll("*").forEach(el=>Array.from(el.attributes).forEach(a=>{if(/^on/i.test(a.name)||/^(href|target|srcdoc)$/i.test(a.name))el.removeAttribute(a.name)}));
   const body=doc.body;
   body.style.cssText="margin:0;overflow:hidden;"+parsed.body.style.cssText;
   const root=doc.createElement("div");root.append(...Array.from(parsed.body.childNodes));
   const card=root.lastElementChild?.firstElementChild as HTMLElement|null;
   if(edit&&card){
     const nodes=Array.from(card.children) as HTMLElement[];
     const cta=nodes.findIndex(n=>n.querySelector("a"));
     nodes.forEach((node,i)=>{
       const region=i===0?"header":i===cta?"button":cta>=0&&i>cta?"finish":"type";
       if(!node.textContent?.trim()&&!node.querySelector("img"))return;
       node.tabIndex=0;node.role="button";node.title="Edit "+region;
       node.style.cursor="pointer";
       node.onclick=e=>{e.preventDefault();jump.current?.(region)};
       node.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();node.click()}};
     });
   }
   const style=doc.createElement("style");style.textContent="img{max-width:100%;height:auto}body{overflow-wrap:anywhere}[role=button]:is(:hover,:focus-visible){outline:2px solid "+getComputedStyle(frame).getPropertyValue("--agent-coral")+";outline-offset:-2px}";
   doc.head.replaceChildren(style);
   body.replaceChildren(root);
   body.onclick=e=>e.preventDefault();
   function size(){if(frame&&!thumbnail&&root.offsetHeight)frame.style.height=Math.ceil(root.getBoundingClientRect().height)+"px"}
   const observer=new ResizeObserver(size);observer.observe(root);size();
   if(!reduced)root.animate([{opacity:.68},{opacity:1}],{duration:motionTokens.duration.fast*1000});
   let current=true;
   const images=Array.from(doc.images);
   images.forEach(img=>{
     const fallback=()=>{
       if(!current)return;
       const alternative=doc.createElement("span");
       alternative.textContent=img.alt||(edit||thumbnail?"":"Signature image unavailable");
       img.replaceWith(alternative);
       size();
     };
     if(img.complete&&!img.naturalWidth)fallback();else img.onerror=fallback;
   });
   Promise.allSettled(images.map(i=>i.decode())).then(()=>{if(current){size();show(true)}});
   const timeout=setTimeout(()=>show(true),2500);
   return ()=>{current=false;observer.disconnect();clearTimeout(timeout)};
 },[html,reduced,thumbnail,!!edit]);
 return <div className={thumbnail?"bs-thumb":"bs-message"} data-ready={ready}>
  {!ready&&(thumbnail?<Skeleton height="100%" variant="block"/>:<EmailSkeleton/>)}
  <iframe title={thumbnail?"Template":"Email preview"} aria-hidden={thumbnail} tabIndex={thumbnail?-1:0} ref={ref} sandbox="allow-same-origin" referrerPolicy="no-referrer" scrolling="no"/>
 </div>
}
