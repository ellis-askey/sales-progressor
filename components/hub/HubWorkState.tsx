"use client";
import {useRouter} from "next/navigation";
import "./hub-work.css";

export function HubWorkState({chain=false,error=false,retry}:{chain?:boolean;error?:boolean;retry?:()=>void}){
  const router=useRouter();
  const name=chain?"Chain actions":"Today’s to-dos";
  return <div className="oc-checks work-card"><section className="oc-card fg-surface" aria-label={name}>
    <header className="oc-head"><h2 className="hw-card-title">{name}</h2></header>
    {error?<div className="oc-empty" role="alert">Couldn’t load {name.toLowerCase()}.
      <button className="oc-action" onClick={retry??(()=>router.refresh())}>Try again</button></div>:
      <div role="status" aria-label={"Loading "+name} className="work-sk">
        {chain?<><div style={{justifyContent:"space-around"}}>{[40,62,40].map((size,index)=>
          <i key={index} className="hw-sk" style={{height:size,width:size,borderRadius:index===1?14:30}}/>)}</div>
          <div><span className="hw-sk" style={{width:"60%"}}/></div><span className="hw-sk" style={{width:"90%"}}/></>:
          <><span className="hw-sk" style={{height:6}}/>{[80,65,75,56].map(width=><div key={width}><i className="hw-sk"/>
            <span className="hw-sk" style={{width:width+"%"}}/></div>)}</>}
      </div>}
  </section></div>;
}
