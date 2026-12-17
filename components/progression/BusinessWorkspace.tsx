"use client";

import {useEffect,useRef,useState,type ReactNode} from "react";
import {useSearchParams} from "next/navigation";
import {SettingsDirectory} from "./SettingsDirectory";
import "./business-workspace.css";

const areas = {
  identity:"Business identity",team:"Team",billing:"Billing & subscription",
  vat:"VAT",invoices:"Invoices",automation:"Automation",other:"More settings"
};
type Area=keyof typeof areas;
type Props = {name:string;demo?:boolean;directoryOnly?:boolean} & Record<Exclude<Area,"billing"|"other">,ReactNode>;
function parse(value:string|null):Area {
  return value && Object.hasOwn(areas,value) ? value as Area : "identity";
}

export function BusinessWorkspace(props:Props){
  const params=useSearchParams();
  const [example,setExample]=useState<Area>("identity");
  const active=props.demo?example:parse(params.get("area"));

  const heading=useRef<HTMLHeadingElement>(null);
  const previous=useRef(active);
  const [seen,visit]=useState<Area[]>([active]);
  useEffect(()=>{
    if(active===previous.current)return;
    previous.current=active;
    visit(old=>old.includes(active)?old:[...old,active]);
    heading.current?.focus({preventScroll:true});
  },[active]);
  function choose(key:Area){

    if(props.demo)setExample(key);
    else if(key!==active){
      const url=new URL(location.href);
      url.searchParams.set("area",key);
      window.history.pushState(null,"",url);
    }
  }
  const entries=(...keys:Area[]):[Area,string][]=>keys.map(key=>[key,areas[key]]);
  const nav=<SettingsDirectory<Area> label="Business settings" value={active} onSelect={choose} groups={[
    {heading:"Business",entries:entries("identity","team")},
    {heading:"Commercial",entries:entries("billing","vat","invoices")},
    {heading:"Operations",entries:entries("automation","other")}
  ]}/>;
  function related(path:string,title:string){
    return props.demo?<span>{title} (app only)</span>:<a className="bw-link" target="_blank" rel="noopener" href={"/agent/settings/"+path}>{title}<span>Open in new tab</span></a>;
  }
  const panels:Record<Area,ReactNode>={
    ...props,
    billing:<>{related("billing","Subscription and payment method")}</>,
    invoices:<>{props.invoices}{related("invoices","All client invoices")}</>,
    automation:<>{props.automation}{related("chases","Chasing rules and timings")}</>,
    other:<>{related("client-portal","Client portal")}{related("emails","Emails")}{related("email-templates","Email templates")}{related("connections","Connections")}</>
  };
  if(props.demo&&props.directoryOnly)return <div className="bw">{nav}</div>;
  return <div className="bw">
    <div className="bw-heading"><h1>Business settings</h1><span>{props.name}</span></div>
    <div className="bw-grid">
      {nav}
      <div className="bw-main">
        <h2 tabIndex={-1} ref={heading}>{areas[active]}</h2>
        {(Object.keys(areas) as Area[]).map(key=>seen.includes(key)||active===key?<section className="bw-panel" key={key} hidden={active!==key}>{panels[key]}</section>:null)}
      </div>
    </div>
  </div>
}